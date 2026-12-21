#!/bin/bash
# DB D-SONO local: thêm các nguồn HIS mà migration 003+ tham chiếu (bản production đã có sẵn)
psql -q -d dsono_db -c "INSERT INTO integration_sources (source_code, source_name, protocol) VALUES
 ('HIS_VNPT','HIS VNPT','REST'),('HIS_VIETTEL','HIS Viettel','REST'),('HIS_FPT','HIS FPT','REST')
 ON CONFLICT (source_code) DO NOTHING;"
psql -q -d dsono_db -c "INSERT INTO doctors (doctor_code, full_name, title) VALUES ('BS_NAM', 'BS NAM (seed cu)', 'Bac si') ON CONFLICT (doctor_code) DO NOTHING;"
psql -q -d dsono_db -c "INSERT INTO rooms (room_code, room_name) VALUES ('ROOM_01','Phong 01'),('ROOM_02','Phong 02'),('ROOM_03','Phong 03') ON CONFLICT (room_code) DO NOTHING;"
echo prereq-ok
