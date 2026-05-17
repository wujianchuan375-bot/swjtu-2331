"""
开发者预测脚本 - 热误差图像分类

约定：实现函数 predict(model_path, input_path, output_path, scale_path=None)
"""

import os
import json
import pickle
from typing import Optional

import numpy as np
import onnxruntime as ort
from PIL import Image


def load_label_names(label_file):
    with open(label_file, 'r', encoding='utf-8') as f:
        label_names = [line.strip() for line in f.readlines()]
    return label_names


def load_normalization_params(norm_file):
    with open(norm_file, 'rb') as f:
        norm_params = pickle.load(f)
    return norm_params['mean'], norm_params['std']


def predict(
    model_path: str,
    input_path: str,
    output_path: str,
    scale_path: Optional[str] = None,
):
    session = ort.InferenceSession(model_path)
    input_name = session.get_inputs()[0].name
    
    _, ext = os.path.splitext(input_path)
    ext = ext.lower()
    
    label_names = None
    if scale_path and os.path.isfile(scale_path) and scale_path.endswith('.txt'):
        try:
            label_names = load_label_names(scale_path)
        except Exception:
            pass
    
    if ext in ('.jpg', '.jpeg', '.png'):
        image = Image.open(input_path).convert('RGB')
        image = image.resize((224, 224))
        image_array = np.array(image, dtype=np.float32) / 255.0
        mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
        std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
        image_array = (image_array - mean) / std
        image_array = np.transpose(image_array, (2, 0, 1))
        image_array = np.expand_dims(image_array, axis=0)
        
        if scale_path and os.path.isfile(scale_path) and scale_path.endswith('.pkl'):
            try:
                mean, std = load_normalization_params(scale_path)
                image_array = (image_array - mean.reshape(1, 3, 1, 1)) / std.reshape(1, 3, 1, 1)
            except Exception:
                pass
    
    elif ext == '.json':
        with open(input_path, 'r', encoding='utf-8') as f:
            payload = json.load(f)
        image_array = np.array(payload.get('input', []), dtype=np.float32)
        if len(image_array.shape) == 3:
            image_array = np.expand_dims(image_array, axis=0)
    
    else:
        raise ValueError(f"不支持的输入扩展名: {ext}")
    
    outputs = session.run(None, {input_name: image_array})
    
    out = {}
    for i, o in enumerate(session.get_outputs()):
        out[o.name] = outputs[i].tolist()
    
    logits = outputs[0][0]
    exp_logits = np.exp(logits - np.max(logits))
    probabilities = exp_logits / np.sum(exp_logits)
    
    predicted_idx = int(np.argmax(probabilities))
    confidence = float(probabilities[predicted_idx])
    
    out['predicted_index'] = predicted_idx
    out['confidence'] = confidence
    out['probabilities'] = probabilities.tolist()
    
    if label_names:
        out['predicted_label'] = label_names[predicted_idx] if predicted_idx < len(label_names) else f"类别 {predicted_idx}"
        out['labels'] = label_names
        out['label_probs'] = {label_names[i] if i < len(label_names) else f"类别 {i}": float(probabilities[i]) for i in range(len(probabilities))}
    else:
        out['predicted_label'] = f"类别 {predicted_idx}"
        out['label_probs'] = {f"类别 {i}": float(probabilities[i]) for i in range(len(probabilities))}
    
    with open(output_path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=2)