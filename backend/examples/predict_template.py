"""
开发者预测脚本模板（复制后按你的模型与数据格式修改）。

约定：实现函数（第 4 个参数为平台上随模型上传的「归一化尺度」文件路径，可无）
    def predict(model_path, input_path, output_path, scale_path=None)

若上传了尺度文件，请在脚本内根据实际格式读取（json / pickle / npy / joblib 等）。

兼容旧脚本：只实现前 3 个参数也可运行，但若该模型配置了尺度文件，必须为 predict 增加第 4 个参数。
"""

from __future__ import annotations

import json
import os
from typing import Optional

import numpy as np
import onnxruntime as ort


def predict(
    model_path: str,
    input_path: str,
    output_path: str,
    scale_path: Optional[str] = None,
):
    session = ort.InferenceSession(model_path)
    _, ext = os.path.splitext(input_path)
    ext = ext.lower()

    if ext == ".csv":
        import pandas as pd

        df = pd.read_csv(input_path)
        x = df.values.astype(np.float32)
    elif ext in (".jpg", ".jpeg", ".png"):
        from PIL import Image

        image = Image.open(input_path).convert("RGB")
        image = image.resize((224, 224))
        x = np.array(image).astype(np.float32)
        x = np.expand_dims(x, axis=0)
    elif ext == ".json":
        with open(input_path, "r", encoding="utf-8") as f:
            payload = json.load(f)
        x = np.array(payload.get("input", []), dtype=np.float32)
    else:
        raise ValueError(f"不支持的输入扩展名: {ext}")

    # 示例：尺度文件为 json，含 mean / std 数组（按你的训练导出格式修改）
    if scale_path and os.path.isfile(scale_path):
        with open(scale_path, "r", encoding="utf-8") as f:
            spec = json.load(f)
        mean = np.array(spec.get("mean", []), dtype=np.float32)
        std = np.array(spec.get("std", []), dtype=np.float32)
        if mean.size and std.size and x.shape[-1] == mean.size:
            x = (x - mean) / np.where(std == 0, np.float32(1e-8), std)

    input_name = session.get_inputs()[0].name
    outputs = session.run(None, {input_name: x})

    out = {}
    for i, o in enumerate(session.get_outputs()):
        out[o.name] = outputs[i].tolist()

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
