import onnxruntime as ort
import pandas as pd
import numpy as np
import json
import os
import sys
import importlib.util
from PIL import Image
from datetime import datetime
from typing import Optional

def run_prediction(model_path: str, input_data_path: str, output_data_path: str, 
                   predict_script_path: Optional[str] = None, 
                   scale_path: Optional[str] = None) -> tuple:
    if predict_script_path and os.path.exists(predict_script_path):
        return run_prediction_with_script(model_path, input_data_path, output_data_path, predict_script_path, scale_path)
    else:
        return run_prediction_default(model_path, input_data_path, output_data_path)

def run_prediction_with_script(model_path: str, input_data_path: str, output_data_path: str,
                               script_path: str, scale_path: Optional[str] = None) -> tuple:
    try:
        spec = importlib.util.spec_from_file_location("predict_module", script_path)
        if spec is None:
            return False, "Cannot load prediction script"
        
        predict_module = importlib.util.module_from_spec(spec)
        sys.modules["predict_module"] = predict_module
        
        try:
            spec.loader.exec_module(predict_module)
        except Exception as e:
            return False, f"Failed to execute script: {str(e)}"
        
        if not hasattr(predict_module, 'predict'):
            return False, "Script does not contain a 'predict' function"
        
        predict_func = getattr(predict_module, 'predict')
        
        try:
            import inspect
            sig = inspect.signature(predict_func)
            if len(sig.parameters) == 4:
                predict_func(model_path, input_data_path, output_data_path, scale_path)
            elif len(sig.parameters) == 3:
                predict_func(model_path, input_data_path, output_data_path)
            else:
                return False, "Predict function must have 3 or 4 parameters"
        except TypeError as e:
            try:
                predict_func(model_path, input_data_path, output_data_path, scale_path)
            except TypeError:
                try:
                    predict_func(model_path, input_data_path, output_data_path)
                except Exception as inner_e:
                    return False, f"Error calling predict function: {str(inner_e)}"
        except Exception as e:
            return False, f"Error calling predict function: {str(e)}"
        
        if os.path.exists(output_data_path):
            return True, None
        else:
            return False, "Script did not generate output file"
    
    except Exception as e:
        return False, str(e)

def run_prediction_default(model_path: str, input_data_path: str, output_data_path: str) -> tuple:
    try:
        session = ort.InferenceSession(model_path)
        
        _, ext = os.path.splitext(input_data_path)
        ext = ext.lower()
        
        if ext == ".csv":
            df = pd.read_csv(input_data_path)
            input_data = df.values.astype(np.float32)
        elif ext in [".jpg", ".jpeg", ".png"]:
            image = Image.open(input_data_path).convert("RGB")
            image = image.resize((224, 224))
            input_data = np.array(image).astype(np.float32)
            input_data = np.expand_dims(input_data, axis=0)
        elif ext == ".json":
            with open(input_data_path, "r", encoding="utf-8") as f:
                payload = json.load(f)
            input_data = np.array(payload.get("input", []), dtype=np.float32)
        else:
            return False, "Unsupported file type"
        
        input_name = session.get_inputs()[0].name
        outputs = session.run(None, {input_name: input_data})
        
        output_dict = {}
        for i, output in enumerate(session.get_outputs()):
            output_dict[output.name] = outputs[i].tolist()
        
        with open(output_data_path, "w", encoding="utf-8") as f:
            json.dump(output_dict, f, ensure_ascii=False, indent=2)
        
        return True, None
    except Exception as e:
        return False, str(e)