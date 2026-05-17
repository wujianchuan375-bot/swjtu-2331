-- 为已存在的 MODELS 表增加预测脚本路径列（Oracle）
-- 在 SQL*Plus / SQL Developer 中于对应 schema 下执行一次

ALTER TABLE MODELS ADD PREDICT_SCRIPT_PATH VARCHAR2(500);

COMMENT ON COLUMN MODELS.PREDICT_SCRIPT_PATH IS '开发者上传的 Python 预测脚本路径';
