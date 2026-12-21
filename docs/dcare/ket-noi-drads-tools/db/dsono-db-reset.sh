#!/bin/bash
# Làm lại DB D-SONO local (WSL): xoá + tạo lại, chạy docker/init-db.sql như container postgres, tạo bảng theo dõi migration rỗng
set -e
dropdb --if-exists dsono_db
createdb -O dsono_user dsono_db
psql -q -v ON_ERROR_STOP=1 -d dsono_db -f /mnt/d/DSONO/docker/init-db.sql
psql -q -d dsono_db -c "ALTER SCHEMA public OWNER TO dsono_user; GRANT ALL ON ALL TABLES IN SCHEMA public TO dsono_user; GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO dsono_user;"
psql -q -d dsono_db -c "DO \$\$ DECLARE r record; BEGIN FOR r IN SELECT tablename FROM pg_tables WHERE schemaname='public' LOOP EXECUTE 'ALTER TABLE public.' || quote_ident(r.tablename) || ' OWNER TO dsono_user'; END LOOP; END \$\$;"
psql -q -d dsono_db -c "CREATE TABLE IF NOT EXISTS schema_migrations (filename VARCHAR(255) PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP); ALTER TABLE schema_migrations OWNER TO dsono_user;"
echo reset-ok
