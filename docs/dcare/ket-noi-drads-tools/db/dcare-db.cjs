// Chạy SQL trên DB của BE: node db.cjs "<sql>"
const path='C:/Users/Admin/Desktop/HIS/HIS-BE-DAO-CARE/';
require(path+'node_modules/dotenv').config({path:path+'.env'});
const {Client}=require(path+'node_modules/pg');
(async()=>{const c=new Client({host:process.env.DATABASE_HOST,port:+process.env.DATABASE_PORT,user:process.env.DATABASE_USER,password:process.env.DATABASE_PASSWORD,database:process.env.DATABASE_NAME});
await c.connect(); if(process.env.DATABASE_SCHEMA) await c.query(`SET search_path TO ${process.env.DATABASE_SCHEMA}`);
const r=await c.query(process.argv[2]); console.log(JSON.stringify(r.rows,null,0)); await c.end();})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
