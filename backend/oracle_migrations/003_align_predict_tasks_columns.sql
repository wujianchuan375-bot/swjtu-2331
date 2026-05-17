-- 将 PREDICT_TASKS 与 ORM 对齐：补齐缺失列（列已存在则跳过）
-- 以拥有 PREDICT_TASKS 的 schema 用户执行

SET SERVEROUTPUT ON

DECLARE
  PROCEDURE add_column(p_name VARCHAR2, p_type VARCHAR2) IS
    c NUMBER;
  BEGIN
    SELECT COUNT(*) INTO c FROM user_tab_columns
     WHERE table_name = 'PREDICT_TASKS' AND column_name = p_name;
    IF c = 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE PREDICT_TASKS ADD ' || p_name || ' ' || p_type;
      DBMS_OUTPUT.PUT_LINE('Added ' || p_name);
    ELSE
      DBMS_OUTPUT.PUT_LINE('Skip ' || p_name || ' (exists)');
    END IF;
  END;
BEGIN
  add_column('USER_ID', 'RAW(16)');
  add_column('MODEL_ID', 'RAW(16)');
  add_column('INPUT_DATA_PATH', 'VARCHAR2(500)');
  add_column('OUTPUT_DATA_PATH', 'VARCHAR2(500)');
  add_column('STATUS', 'VARCHAR2(20)');
  add_column('ERROR_MESSAGE', 'CLOB');
  add_column('CREATED_AT', 'TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL');
  add_column('COMPLETED_AT', 'TIMESTAMP');
EXCEPTION
  WHEN OTHERS THEN
    DBMS_OUTPUT.PUT_LINE('Error: ' || SQLERRM);
    RAISE;
END;
/

EXIT;
