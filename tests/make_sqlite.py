"""Crea una base SQLite de pruebas a partir de forja-app/schema.sql (MySQL). Uso: make_sqlite.py salida.db [schema.sql]"""
import re, sqlite3, sys, os
here = os.path.dirname(os.path.abspath(__file__))
schema = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, '..', 'forja-app', 'schema.sql')
s = open(schema, encoding='utf-8').read()
s = re.sub(r'--[^\n]*', '', s)
s = re.sub(r'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY', 'INTEGER PRIMARY KEY AUTOINCREMENT', s)
s = re.sub(r'\b(TINYINT|INT)\s*(\(\d+\))?\s*UNSIGNED', 'INTEGER', s)
s = re.sub(r'\bCHAR\(\d+\)|VARCHAR\(\d+\)|MEDIUMTEXT|DATETIME', 'TEXT', s)
s = re.sub(r' CHARACTER SET ascii COLLATE ascii_bin', '', s)
s = re.sub(r'\)\s*ENGINE=[^;]*;', ');', s)
s = re.sub(r'(?m)^\s*INDEX[^\n]*\n', '', s)
s = re.sub(r'\bTINYINT\(1\)', 'INTEGER', s)
out = sys.argv[1]
if os.path.exists(out): os.remove(out)
c = sqlite3.connect(out); c.executescript(s); c.commit()
