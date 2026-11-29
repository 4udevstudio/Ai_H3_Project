# ReelFire — ComfyUI บนเครื่อง GPU แยก

**4udevstudio By Firework**

เว็บ Next.js, Postgres และ FastAPI อยู่บนเซิร์ฟเวอร์ Linux ส่วน ComfyUI อยู่บนเครื่อง GPU ของเจ้าของ เชื่อมด้วย Cloudflare Tunnel สองเส้น ไม่ใช้ดิสก์ร่วม

- เว็บสาธารณะ: `https://reelfire.4udevstudio.com` → `http://localhost:3000`
- ComfyUI ส่วนตัว: `https://comfy.4udevstudio.com` → `http://localhost:8188` ผ่าน Cloudflare Access Service Token

ตัวอย่างใน `.env` ของเซิร์ฟเวอร์ (โทเคนเป็นตัววางเท่านั้น):

```bash
PUBLIC_APP_URL=https://reelfire.4udevstudio.com
COMFYUI_API_BASE_URL=https://comfy.4udevstudio.com
CF_ACCESS_CLIENT_ID=replace-with-access-client-id
CF_ACCESS_CLIENT_SECRET=replace-with-access-client-secret
INTERNAL_API_SECRET=replace-with-a-long-random-string
```

ถ้าไม่ตั้ง `COMFYUI_API_BASE_URL` ระบบใช้ `http://127.0.0.1:8188` ส่วนหัว Access จะถูกส่งเมื่อตัวแปรนั้นไม่ว่าง

Based on Ai-H3-Studio-Generator by Ton (MIT)

## A. อุโมงค์เว็บบนเซิร์ฟเวอร์ Linux

ดู [cloudflare-tunnel.th.md](cloudflare-tunnel.th.md) โฮสต์คือ `reelfire.4udevstudio.com` คอนฟิกตัวอย่าง `deploy/cloudflared/config.example.yml`

บริการ `reelfire-backend` ฟัง `127.0.0.1:8000` Postgres ของ compose ฟัง `127.0.0.1:5432` และอ่าน `POSTGRES_PASSWORD` จากสภาพแวดล้อม

## B. อุโมงค์ ComfyUI บนเครื่อง GPU

เปิด ComfyUI ด้วย `--listen 127.0.0.1` เท่านั้น

Windows:

```powershell
cloudflared tunnel login
cloudflared tunnel create reelfire-comfy
cloudflared tunnel route dns reelfire-comfy comfy.4udevstudio.com
cloudflared service install
```

ใช้ `deploy/cloudflared/comfyui-pc.example.yml` แล้วใส่ Tunnel ID กับพาธ credentials จริง

Linux บนเครื่อง GPU:

```bash
sudo cloudflared --config /etc/cloudflared/comfyui.yml service install
sudo systemctl enable --now cloudflared
```

ingress มีแค่ `comfy.4udevstudio.com` แล้วปิดด้วย `http_status:404`

## Access Service Token

1. Zero Trust → Access → Applications → Self-hosted → `comfy.4udevstudio.com`
2. นโยบาย **Service Auth**
3. สร้าง Service Token ชื่อ `reelfire-server` แล้วนำ Client ID / Secret ไปไว้ใน `.env` บนเซิร์ฟเวอร์ อย่า commit

```bash
curl -sS -o /dev/null -w "%{http_code}\n" "https://comfy.4udevstudio.com/system_stats" \
  -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET"
```

คำสั่งเดียวกันโดยไม่มีสองส่วนหัวต้องไม่ผ่าน (มักเป็น 403)

## พฤติกรรมฝั่งเซิร์ฟเวอร์

ไม่มีโฟลเดอร์ร่วม รูปอ้างอิงและเฟรมถูกส่งด้วย `POST /upload/image` รวมถึง `POST /api/uploads/reference` ผลลัพธ์ถูกดึงด้วย `GET /view` มาไว้ที่ `outputs/` แล้ว ffmpeg ตัดเฟรมและรวมคลิปบนเซิร์ฟเวอร์

ส่วนหัว Access ไปกับทุก HTTP และกับ handshake ของ websocket ถ้า websocket ล้ม ระบบอ่าน `/history` แทน

`GET /api/system/connection` คืน `transport` เป็น `local`, `cloudflare`, `runpod` หรือ `remote` และ `cloudflare_access` เป็นจริงหรือเท็จ โดยไม่คืนค่าโทเคน

## รหัสผ่านแอดมิน

`SEED_ADMIN_PASSWORD` ถ้าว่าง seed จะสุ่มรหัสพิมพ์ครั้งเดียว และไม่เขียนทับรหัสเดิมเมื่อ seed ซ้ำ ต้องยาวอย่างน้อย 12 ตัวถ้าระบุ รหัส `changeme` และรหัสที่สั้นกว่า 8 ตัวล็อกอินไม่ได้ การไม่ตั้งค่านี้ไม่ได้ปิดการล็อกอินของรหัสที่ seed หรือ `create-admin` สร้างไว้

## แก้ปัญหา

| อาการ | แนวทาง |
|---|---|
| 403 จาก Access | โทเคนหรือนโยบาย Service Auth ไม่ตรง |
| websocket ไม่ขึ้น | งานไปต่อด้วย `/history` |
| อัปโหลดใหญ่แล้ว timeout | เพิ่ม `comfyui_remote_request_timeout_seconds` |
| ไม่เจอไฟล์ใน input | โหมด remote ต้องอัปโหลด ไม่ก็อปปี้ |
| พอร์ต 8188 เปิดออกนอก | ใช้ `--listen 127.0.0.1` |
