# เชื่อม TOMS ISO Digital Center กับ Supabase (Phase 1: Cloud Metadata Sync)

โปรเจกต์ ISO: `syqjsilylrzwpluvnmlg`  
ไม่ใช้โปรเจกต์ TOMS STOCK ไม่เปิดแพ็กเกจเสียเงิน ไม่อัปโหลดไฟล์แนบจริงใน Phase 1

## ขั้นที่ 1 — สร้างตารางใน ISO เท่านั้น

1. เปิด https://supabase.com/dashboard/project/syqjsilylrzwpluvnmlg
2. ตรวจสอบว่าชื่อและ Project ID ตรงกับ ISO ไม่ใช่ TOMS STOCK
3. เลือก **SQL Editor > New query**
4. คัดลอก SQL ทั้งหมดจากไฟล์ `supabase/iso-cloud-setup.sql` ใน Pull Request แล้วกด Run
5. ตรวจสอบ Table Editor: `toms_iso_cloud_members_v1`, `toms_iso_cloud_snapshots_v1` และ view `toms_iso_cloud_document_registry_v1`

SQL จะเปิด Row Level Security (RLS), ไม่อนุญาต anon และต้องมีบัญชี Auth ที่ได้รับอนุญาตเป็นราย UUID เท่านั้น

## ขั้นที่ 2 — บัญชีผู้ใช้ ISO (ไม่ใช่ GitHub password)

1. Supabase Dashboard > Authentication > Users > Add user / Create user
2. สร้างบัญชีอีเมลและรหัสผ่านสำหรับผู้ควบคุมทะเบียนที่ได้รับอนุญาต ยืนยันอีเมลตามขั้นตอนที่แสดง
3. คัดลอก **User UID** ของบัญชีที่ถูกต้อง
4. กลับ SQL Editor แล้วรันคำสั่งต่อไปนี้ โดยแทน UUID ตัวอย่างด้วย UID จริง:

```sql
insert into public.toms_iso_cloud_members_v1(user_id)
values ('00000000-0000-0000-0000-000000000000'::uuid)
on conflict (user_id) do nothing;
```

ตรวจสอบว่ามีสมาชิกเพียงคนที่ได้รับอนุญาต:

```sql
select user_id, created_at from public.toms_iso_cloud_members_v1;
```

หากระบบนี้ใช้คนเดียว ให้ปิดการสมัครบัญชีใหม่โดยสาธารณะใน Auth settings เมื่อสร้างบัญชีเรียบร้อยแล้ว ห้ามใช้ secret key หรือ service_role key ในหน้าเว็บ และไม่ต้องส่งรหัสผ่านให้ ChatGPT

## ขั้นที่ 3 — Merge และใช้งาน

- เก็บไฟล์ Backup 3.3 GB และไฟล์ทะเบียนที่กู้ไว้ในพื้นที่ที่บริษัทอนุญาต ตรวจสอบว่าจำนวนรายการครบก่อน Merge
- ตรวจสอบ Pull Request, Merge หลัง SQL และบัญชี Auth พร้อม แล้วรอ Cloudflare Deploy
- เปิดเว็บบนเบราว์เซอร์เดิมที่มีทะเบียน เลือกเมนู **Cloud Sync** หรือปุ่ม **LOCAL MODE**
- เข้าสู่ระบบด้วยบัญชี ISO Auth ที่สร้างในขั้นที่ 2
- ตรวจสอบจำนวนทะเบียนเครื่องและ Cloud หาก Cloud ว่าง ให้กด **บันทึกทะเบียนเครื่องนี้ขึ้น Cloud** และอ่านคำยืนยัน
- เมื่อสถานะ CLOUD SYNC ขึ้น และจำนวน Cloud ตรงกับทะเบียนจริงแล้ว ระบบจะซิงก์อัตโนมัติเมื่อบันทึก/แก้ไข/ลบ/กู้ถังขยะในแท็บที่ล็อกอิน
- ทดสอบ **ไม่ต้องล้างข้อมูลเดิม**: เปิดเบราว์เซอร์หรือโปรไฟล์ทดสอบที่ไม่มีข้อมูล แล้วล็อกอินบัญชีเดียวกัน เลือก **กู้ทะเบียน Cloud ลงเครื่องว่าง** ตรวจสอบจำนวนเอกสารและ Revision
- หากทะเบียนสองฝั่งต่างกัน Cloud Sync จะหยุดไว้ก่อน ไม่เขียนทับเอง กดตรวจสอบสถานะและดาวน์โหลดทะเบียน Cloud ก่อนตัดสินใจส่งข้อมูลอีกครั้ง
- การคืนข้อมูลอนุญาตเฉพาะเครื่องว่าง (ทะเบียนและถังขยะว่าง) ไม่มีการล้าง/เขียนทับทะเบียนท้องถิ่นให้อัตโนมัติ
- การซิงก์ใช้เวอร์ชันแบบ atomic compare-and-swap: แท็บเก่าไม่สามารถเขียนทับ Cloud รุ่นใหม่ได้โดยไม่ตรวจสอบอีกครั้ง เก็บ snapshot ก่อนหน้าไว้ 1 รุ่น (เข้าถึงได้จาก SQL Editor โดยผู้ดูแล)
- เมื่อปิดหรือรีเฟรชหน้าเว็บต้องล็อกอิน Cloud ใหม่ (Session ไม่เก็บใน localStorage) ข้อมูลใน Browser เดิมยังเปิดได้ตามปกติแม้ไม่ได้ล็อกอิน Cloud

ตรวจสอบจำนวนและเวอร์ชันที่เก็บจริงด้วย SQL:

```sql
select owner_id, version, updated_at,
       jsonb_array_length(payload->'documents') as document_count,
       jsonb_array_length(payload->'trash') as trash_count,
       pg_column_size(payload) as metadata_bytes
from public.toms_iso_cloud_snapshots_v1;

select count(*) as document_count from public.toms_iso_cloud_document_registry_v1;
```

## ขอบเขต / ข้อจำกัด

- Cloud เก็บ metadata, เอกสาร, revisionHistory, ถังขยะ, การอนุมัติและการรับทราบที่บันทึกใน record รวมถึงชื่อไฟล์ แต่ **ไม่เก็บไฟล์จริง** (attachment ทุก revision = null ใน Cloud)
- เปิดไฟล์แนบบนเครื่องเดิมได้ถ้ายังมีใน IndexedDB; เครื่องใหม่ที่กู้จาก Cloud จะไม่มีไฟล์แนบ แอปต้องกู้คืนไฟล์จริงใน Phase 2 จาก Backup ต้นฉบับ ซึ่งจะตรวจขนาดก่อนเลือกที่จัดเก็บเพื่อคง Free Plan
- IndexedDB ยังคงเป็น working store; Supabase เป็น cloud backup/sync ของทะเบียน ไม่ใช่ cloud-first CRUD หรือระบบร่วมแก้หลายผู้ใช้งาน ความขัดแย้งเวอร์ชันต้องแก้ด้วยการตรวจสอบก่อน
- การตั้งค่าธีม, localStorage และการตั้งค่าเฉพาะเครื่องไม่ซิงก์ บัญชี Auth แต่ละบัญชีมี snapshot แยกกัน
- ต้องเปิดแท็บที่เข้าสู่ระบบไว้ในระหว่างแก้ไขเพื่อซิงก์ การแก้ไขในอีกแท็บที่ไม่ได้เข้าสู่ระบบจะต้องกลับมาตรวจสอบสถานะและบันทึกขึ้น Cloud เอง
- ขนาด metadata จำกัด 7 MiB ฝั่งเว็บ (8 MiB ฝั่ง SQL) เพื่อไม่ส่งไฟล์ขนาดใหญ่เป็น JSON ขึ้น Database; no Storage bucket
- ทดสอบจริงได้เมื่อ SQL และบัญชี Auth พร้อมเท่านั้น อย่าลบ Backup เดิมจนตรวจสอบไฟล์แนบครบ
