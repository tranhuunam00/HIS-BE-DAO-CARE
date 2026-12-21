#!/bin/bash
# Thông tin Postgres trong WSL Ubuntu (chỉ đọc)
pg_lsclusters
su postgres -c "psql -tAc 'select datname from pg_database'"
grep -E "^listen_addresses|^port" /etc/postgresql/14/main/postgresql.conf
