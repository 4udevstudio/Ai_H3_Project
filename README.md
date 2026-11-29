# ReelFire

**4udevstudio By Firework**

> สตูดิโอสร้างวิดีโอ AI บนเครื่องคุณเอง — รัน MiniMax H3 ผ่าน ComfyUI พร้อมคิวงาน, คลังมีเดีย, ต่อคลิปต่อเนื่อง, รวมคลิป และผู้ช่วยเขียน prompt ด้วย Gemma VLM

ใช้งานผ่านเว็บเบราว์เซอร์ รองรับทั้ง **เครื่องเดียว**, **หลายเครื่องในวง LAN**, **มือถือ/แท็บเล็ต** และสลับไปใช้ **GPU บน RunPod** ได้จากหน้า Settings

Based on [Ai-H3-Studio-Generator](https://github.com/tontheonelove/Ai-H3-Studio-Generator) by Ton (MIT). The upstream `LICENSE` is unchanged.


---

## สารบัญ

- [1. System Requirements](#1-system-requirements)
- [2. ขั้นตอนการติดตั้ง (Windows)](#2-ขั้นตอนการติดตั้ง-windows)
- [2.1 Linux and macOS](#21-linux-and-macos)
- [3. การรันโปรแกรม](#3-การรันโปรแกรม)
- [4. Feature ที่มีตอนนี้](#4-feature-ที่มีตอนนี้)
- [โครงสร้างโปรเจค](#โครงสร้างโปรเจค)
- [แก้ปัญหาเบื้องต้น](#แก้ปัญหาเบื้องต้น)
- [ข้อจำกัดที่ทราบ](#ข้อจำกัดที่ทราบ)
- [Short-film compute API (/jobs)](#short-film-compute-api-jobs)
- [แผนพัฒนาต่อ](#แผนพัฒนาต่อ)

---

## 1. System Requirements

### 1.1 ฮาร์ดแวร์

| รายการ | ต่ำสุด | แนะนำ | หมายเหตุ |
|---|---|---|---|
| **GPU** | NVIDIA 8 GB VRAM | **NVIDIA 12 GB ขึ้นไป** (เช่น RTX 4070 Super / 3060 12G / 4070 Ti Super) | 8 GB ใช้ได้เฉพาะ 0.1–0.35 MP |
| **VRAM (Cloud)** | — | 24 GB ขึ้นไป (RunPod A5000 / 4090 / L40S) | เรนเดอร์ 15 MP·15s ได้สบาย |
| **CPU** | 4 cores | 8 cores ขึ้นไป (เช่น i5-14400F) | ใช้ตอน encode วิดีโอ / ffmpeg |
| **RAM** | 16 GB | **32 GB** | text encoder ขนาดใหญ่มีการ offload ลง RAM |
| **ดิสก์** | 60 GB ว่าง | **100 GB+ SSD/NVMe** | โมเดลรวมหลายสิบ GB + ผลลัพธ์โตขึ้นเรื่อย ๆ |
| **ระบบ** | Windows 10/11 64-bit | Windows 11 | ทดสอบบน Windows เป็นหลัก |

**แนวทางเลือกความละเอียดตาม VRAM (12 GB)**

| Resolution | 5 วินาที | 10 วินาที | 15 วินาที |
|---|---|---|---|
| 0.25 MP | ✅ | ✅ | ✅ |
| 0.35 MP | ✅ | ✅ | ✅ |
| 0.5 MP | ✅ | ✅ | ⚠️ เสี่ยง OOM |
| 0.75 MP | ✅ | ⚠️ | ❌ |
| 1.0 MP | ⚠️ | ❌ | ❌ |

> ถ้าเจอ CUDA out of memory → **ลด MP ก่อนลดความยาว** (MP มีผลต่อ VRAM มากกว่า)

### 1.2 ซอฟต์แวร์ที่ต้องมี

| ซอฟต์แวร์ | เวอร์ชัน | ใช้ทำอะไร | ดาวน์โหลด |
|---|---|---|---|
| **Node.js** | 20 LTS ขึ้นไป (แนะนำ 22 LTS) | รันหน้าเว็บ Next.js | https://nodejs.org |
| **Docker Desktop** | ล่าสุด | รัน PostgreSQL ให้หน้าเว็บ | https://www.docker.com/products/docker-desktop/ |
| **Python** | **3.11** | รัน FastAPI backend | https://www.python.org/downloads/release/python-3119/ |
| **Git** | ล่าสุด | clone / อัปเดตโค้ด | https://git-scm.com |
| **FFmpeg + FFprobe** | 6.x ขึ้นไป | สร้าง thumbnail, อ่านความยาว, ดึงเฟรม, รวมคลิป | https://www.gyan.dev/ffmpeg/builds/ |
| **ComfyUI** | **0.45 ขึ้นไป** | เครื่องสร้างวิดีโอ + VLM | https://github.com/comfyanonymous/ComfyUI |
| **NVIDIA Driver** | ล่าสุด | CUDA | https://nvidia.com/drivers |

> ⚠️ ตอนติดตั้ง Python **ต้องติ๊ก `Add python.exe to PATH`**
> ⚠️ ComfyUI ต้องเป็น 0.45+ เพราะฟีเจอร์สร้าง prompt ใช้ node `TextGenerateV2` และ `PreviewAny`

### 1.3 โมเดลที่ต้องมีใน ComfyUI

| ไฟล์ | วางไว้ที่ | ใช้กับ |
|---|---|---|
|[minimax_h3_fl2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_fl2va_pruned_int8_convrot.safetensors) | `models/diffusion_models/` | T2V + FL2VA |
|[minimax_h3_ref2va_pruned_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) | `models/diffusion_models/` | REF2VA |
|[qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) | `models/text_encoders/` | CLIP ของ H3 |
|[minimax_h3_video_vae_int8_convrot.safetensors](https://huggingface.co/Kijai/MiniMax-H3-experimental/blob/main/minimax_h3_video_vae_int8_convrot.safetensors) | `models/vae/` | ถอดรหัสภาพ |
|[minimax_h3_audio_vae_fp32.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) | `models/vae/` | ถอดรหัสเสียง |
|[pika_h3_flex_fl2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_fl2va_v1_bf16.safetensors) | `models/loras/` | LoRA เร่งความเร็ว (FL2VA) |
|[pika_h3_flex_ref2va_v1_bf16.safetensors](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/loras/pika_h3_flex_ref2va_v1_bf16.safetensors)| `models/loras/` | LoRA เร่งความเร็ว (REF2VA) |
|[gemma4_e4b_it_fp8_scaled.safetensors](https://huggingface.co/Comfy-Org/gemma-4/blob/main/text_encoders/gemma4_e4b_it_fp8_scaled.safetensors) | `models/text_encoders/` | สร้าง prompt จากรูป (VLM) |
|[MiniMax-H3-FL2VA-Pruned-Q3_K_M.gguf](https://huggingface.co/Abiray/MiniMax-H3-Pruned-GGUF/blob/main/MiniMax-H3-FL2VA-Pruned-Q3_K_M.gguf) | `models/unet/` | T2V + FL2V (Low VRAM) |
|[MiniMax-H3-Ref2VA-Pruned-Q3_K_M.gguf](https://huggingface.co/Abiray/MiniMax-H3-Pruned-GGUF/blob/main/MiniMax-H3-Ref2VA-Pruned-Q3_K_M.gguf) | `models/unet/` | REF2V (Low VRAM) |
|[qwen3vl-32B-MiniMax-H3-Q4_K_M.gguf](https://huggingface.co/realrebelai/MiniMax-H3_GGUFs/blob/main/qwen3vl-32B-MiniMax-H3-Q4_K_M.gguf)| `models/text_encoders/` | CLIP (Low VRAM) |
|[relayvsr_x2_lightx2v_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/RelayVSR/blob/main/diffusion_models/relayvsr_x2_lightx2v_int8_convrot.safetensors) | `models/diffusion_models/` | UpScale Model |
|[relayvsr_flash_vae_x2_fp32.safetensors](https://huggingface.co/Comfy-Org/RelayVSR/blob/main/vae/relayvsr_flash_vae_x2_fp32.safetensors) | `models/vae` | UpScale Model |

### 1.4 พอร์ตที่ใช้

| พอร์ต | บริการ | เปิดให้ LAN |
|---|---|---|
| `3000` | หน้าเว็บ (Next.js) | ✅ |
| `8000` | API (FastAPI) | ✅ |
| `5432` | PostgreSQL (`127.0.0.1` only) | ❌ |
| `8188` | ComfyUI | เฉพาะเครื่องที่รัน (หรือ RunPod) |

---

## 2. ขั้นตอนการติดตั้ง (Windows)

### ขั้นที่ 1 — ติดตั้งซอฟต์แวร์พื้นฐาน

ติดตั้ง Node.js, Python 3.11 (ติ๊ก Add to PATH), Git แล้วเปิด **Command Prompt** ใหม่เพื่อเช็ก:

```bat
node -v
python --version
git --version
```

ต้องขึ้นเวอร์ชันครบทั้ง 3 ตัว

### ขั้นที่ 2 — ติดตั้ง FFmpeg

1. ดาวน์โหลด `ffmpeg-release-full.7z` จาก https://www.gyan.dev/ffmpeg/builds/
2. แตกไปที่ `C:\ffmpeg`
3. เพิ่ม `C:\ffmpeg\bin` เข้า **PATH**
   - Start → ค้นหา "environment variables" → Environment Variables
   - ที่ `Path` → Edit → New → `C:\ffmpeg\bin`
4. เปิด CMD ใหม่ laluเช็ก:

```bat
ffmpeg -version
ffprobe -version
```

> ถ้าไม่อยากแก้ PATH → ตั้งค่า `ffmpeg_path` ใน `backend\config.json` แทนได้

### ขั้นที่ 3 — ติดตั้ง ComfyUI + โมเดล

1. ติดตั้ง ComfyUI (แนะนำแบบ portable สำหรับ Windows)
2. วางโมเดลทุกไฟล์ตามตารางในข้อ 1.3
3. ติดตั้ง custom nodes ที่ workflow ใช้ (ถ้ามี)
4. เปิด ComfyUI แล้วเช็กว่าเข้า `http://127.0.0.1:8188` ได้

### ขั้นที่ 4 — วางโปรเจคไว้ที่ path ที่ต้องการ

ตัวอย่างในเอกสารนี้ใช้:

```
D:\minimax-h3-studio
```

> หลีกเลี่ยง path ที่มีภาษาไทยหรือช่องว่าง จะลดปัญหาตอน build

### ขั้นที่ 5 — รันตัวติดตั้ง

ดับเบิลคลิก:

```
install.bat
```

สคริปต์จะทำตามลำดับ:

```
[DB]  docker compose up -d postgres   เปิด PostgreSQL แล้วรอจน healthy
[1/5] npm install                      ติดตั้ง dependencies หน้าเว็บ
[2/5] prisma migrate deploy + seed     สร้างตาราง Postgres และข้อมูลตัวอย่าง
[3/5] npm run build                    build หน้าเว็บโหมด production
[4/5] python venv + pip install        สร้าง venv + ติดตั้ง dependencies backend
```

`install.bat`, `start.bat`, `start-fast.bat`, `update.bat` และสคริปต์ `.sh` บน Linux/macOS จะถือว่า `DATABASE_URL` ที่โฮสต์เป็น `127.0.0.1` หรือ `localhost` คือ Postgres ที่มากับโปรเจค (`docker compose up -d postgres` แล้วรอจน healthy) ถ้า `DATABASE_URL` ชี้ไปที่ Postgres เครื่องอื่น จะข้าม Docker รวมถึงกรณีที่ไม่ได้ติดตั้ง Docker ถ้าไม่พบ Docker และยังใช้ค่าตัวอย่าง จะขึ้นข้อความให้ติดตั้ง Docker หรือชี้ `DATABASE_URL` ไปที่ Postgres ที่มีอยู่แล้ว ถ้าตั้ง `DATABASE_URL` เป็นค่าอื่นที่ไม่ใช่ค่าตัวอย่าง สคริปต์จะใช้ค่านั้นต่อแม้ไม่มี Docker

ค่าใน `.env.example` สำหรับเครื่องตัวเองเท่านั้น:

```
POSTGRES_PASSWORD=
DATABASE_URL="postgresql://reelfire:replace-with-postgres-password@127.0.0.1:5432/reelfire?schema=public"
SEED_ADMIN_PASSWORD=
INTERNAL_API_SECRET=
```

Postgres จาก `docker-compose.yml` ฟังเฉพาะ `127.0.0.1:5432` และต้องมี `POSTGRES_PASSWORD` ใน `.env` ไม่มีรหัสเริ่มต้นใน compose `install.sh` / `install.bat` จะสุ่มรหัสลง `.env` เมื่อยังว่างหรือยังเป็นตัวอย่าง แล้วใส่รหัสเดียวกันใน `DATABASE_URL` ผู้ใช้ตัวอย่างหลัง seed คือ `admin@reelfire.local` แฮชด้วย bcryptjs 10 rounds รหัสที่ผู้ใช้ตั้งใหม่ใช้ 12 rounds และ `bcryptjs.compare` ตรวจได้ทั้งสองแบบ ถ้าไม่ตั้ง `SEED_ADMIN_PASSWORD` สคริปต์ seed จะสุ่มรหัสอย่างน้อย 20 ตัว (URL-safe) แล้วพิมพ์ครั้งเดียวให้เก็บไว้ การ seed ซ้ำจะไม่เปลี่ยนรหัสที่มีอยู่แล้ว รหัส `changeme` และรหัสที่สั้นกว่า 8 ตัวใช้ล็อกอินไม่ได้ การไม่ตั้ง `SEED_ADMIN_PASSWORD` ไม่ได้ปิดการล็อกอินของรหัสที่สร้างไว้แล้ว สร้างแอดมินคนแรกได้ด้วย `npm run create-admin` เมื่อตั้ง `ADMIN_EMAIL` และ `ADMIN_PASSWORD` (อย่างน้อย 8 ตัว ไม่ใช่ `changeme`) และยังไม่มีผู้ใช้ในตาราง รายละเอียดตารางอยู่ใน `docs/DATABASE.md`

FastAPI ฟัง `127.0.0.1:8000` ทุกสคริปต์เริ่ม ถ้า `INTERNAL_API_SECRET` ว่าง ทุกเส้นทางยกเว้น `GET /health` ได้ 503 `install.sh` จะสุ่มค่านี้ใส่ `.env` เมื่อยังว่างหรือยังเป็นข้อความตัวอย่าง

### ความปลอดภัยก่อนเปิดออกอินเทอร์เน็ต

อย่าใช้รหัสฐานข้อมูลตัวอย่างหรือปล่อย `INTERNAL_API_SECRET` ว่างเมื่อเปิดผ่าน Cloudflare Tunnel หรือเครื่องอื่น

1. สุ่มรหัสยาว เช่น `node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"` สองค่า คนละค่า
2. ตั้ง `POSTGRES_PASSWORD` เป็นค่าแรกใน environment หรือใน `.env` (Docker Compose อ่านไฟล์นี้ตอน `docker compose up`)
3. ใส่รหัสเดียวกันใน `DATABASE_URL` โฮสต์ยังเป็น `127.0.0.1`
4. ตั้ง `INTERNAL_API_SECRET` เป็นค่าที่สอง
5. ถ้า volume ของ Postgres ถูกสร้างด้วยรหัสเก่าไปแล้ว ให้เข้า container แล้วรัน `ALTER USER reelfire WITH PASSWORD '...'` หรือลบ volume แล้วเริ่มใหม่ (`docker compose down -v` จะลบข้อมูล)
6. ปล่อย `SEED_ADMIN_PASSWORD` ว่างเพื่อรับรหัสแอดมินแบบสุ่มตอน seed ครั้งแรก หรือตั้งเองให้ยาวอย่างน้อย 12 ตัวก่อน seed ครั้งแรกเท่านั้น

ระหว่างทางจะสร้าง `backend\config.json` จาก `config.example.json` ให้อัตโนมัติ

### ขั้นที่ 6 — แก้ค่า config

เปิด `backend\config.json` แล้วแก้ path ให้ตรงกับเครื่องคุณ:

```json
{
  "comfyui_root": "D:\\ComfyUI_windows_portable\\ComfyUI",
  "comfyui_input_dir": "D:\\ComfyUI_windows_portable\\ComfyUI\\input",
  "ffmpeg_path": "C:\\ffmpeg\\bin\\ffmpeg.exe"
}
```

> ใช้ `\\` (backslash คู่) ใน JSON เสมอ
> คีย์อื่น ๆ ดูได้จาก `backend\config.example.json`

### ขั้นที่ 7 — เปิด Firewall (ครั้งแรกเท่านั้น)

ตอนรันครั้งแรก Windows จะถาม_ALLOW_ → เลือก **Private networks** แล้วกด Allow ทั้ง **Node.js** และ **Python**

ถ้าเผลอกด Cancel ไป ให้เปิด CMD แบบ **Run as administrator** แล้วรัน:

```bat
netsh advfirewall firewall add rule name="H3 Studio Web" dir=in action=allow protocol=TCP localport=3000
netsh advfirewall firewall add rule name="H3 Studio API" dir=in action=allow protocol=TCP localport=8000
```

✅ ติดตั้งเสร็จแล้ว

---

## 2.1 Linux and macOS

The `.sh` scripts follow the same steps as the Windows `.bat` files. They use `bash`, `set -euo pipefail`, `python3.11` when it exists (otherwise `python3`), a virtualenv at `backend/venv`, and `ffmpeg`/`ffprobe` from `PATH`.

```bash
chmod +x install.sh start.sh start-fast.sh update.sh backend/run.sh scripts/ensure-postgres.sh
./install.sh
```

`install.sh` checks Node, Python, and ffmpeg, then copies these files only when they are missing:

- `.env` from `.env.example`
- `backend/.env` from `backend/.env.example`
- `backend/config.json` from `backend/config.example.json`

Edit `backend/config.json` so `comfyui_root` and `comfyui_input_dir` point at this machine. Leave `ffmpeg_path` empty when ffmpeg is already on `PATH`. Do not commit `.env` or `config.json`.

```bash
./start.sh        # build Next.js, then FastAPI :8000 and Next :3000
./start-fast.sh   # skip the rebuild; requires a previous ./start.sh
./update.sh       # git pull --rebase, npm, pip, prisma, rebuild
./backend/run.sh  # API only, 127.0.0.1:8000, with --reload
```

`install.sh` then starts Postgres the same way as `install.bat` (`scripts/ensure-postgres.sh`), runs `npx prisma migrate deploy` and `npx prisma db seed`. `start.sh`, `start-fast.sh`, and `update.sh` wait for that database and run `npx prisma migrate deploy` before FastAPI and Next.js. Details are in `docs/DATABASE.md`.

`ffmpeg` install examples: `sudo apt install ffmpeg` or `brew install ffmpeg`. Docker Engine (or Docker Desktop) is required for the bundled database.

A systemd unit for the API can be named `reelfire-backend` (for example `reelfire-backend.service`), running uvicorn from `backend/venv` on `127.0.0.1:8000`. ComfyUI should be started with `--listen 127.0.0.1`.

Publishing the site: [docs/cloudflare-tunnel.th.md](docs/cloudflare-tunnel.th.md) (`reelfire.4udevstudio.com` → `http://localhost:3000`). A separate GPU PC: [docs/remote-comfyui.th.md](docs/remote-comfyui.th.md) (`comfy.4udevstudio.com` stays behind Cloudflare Access).

---

## 3. การรันโปรแกรม

### 3.1 ลำดับการเปิด

```
1. เปิด ComfyUI            → http://127.0.0.1:8188  (ต้องเปิดค้างไว้)
2. ดับเบิลคลิก start.bat    → เปิด backend + frontend ให้อัตโนมัติ
3. เปิดเบราว์เซอร์          → http://localhost:3000
```

### 3.2 เลือกสคริปต์ให้เหมาะกับสถานการณ์

| สคริปต์ | ทำอะไร | ใช้เมื่อ | เวลาบูต |
|---|---|---|---|
| **`start.bat`** | build หน้าเว็บใหม่ทุกครั้ง แล้วรัน production | หลังแก้โค้ด / `git pull` / ไม่มั่นใจว่าโค้ดล่าสุด | ~1 นาที |
| **`start-fast.bat`** | ข้าม build ใช้ของเดิมที่ build ไว้ | เปิดใช้งานประจำวัน ไม่ได้แก้โค้ด | ~5 วินาที |

> **ขี้เกียจคิด ใช้ `start.bat` เสมอได้** — ปลอดภัยสุด แค่รอ build นานขึ้นหน่อย

ทั้งสองสคริปต์จะเปิด 2 หน้าต่างค้างไว้:

```
[H3 Backend]   ← log ของ API, คิวงาน, ComfyUI
[H3 Frontend]  ← log ของหน้าเว็บ
```

### 3.3 เข้าใช้งาน

| จากที่ไหน | URL |
|---|---|
| เครื่องที่รัน | `http://localhost:3000` |
| เครื่องอื่นใน LAN | `http://<IP เครื่องที่รัน>:3000` เช่น `http://10.1.1.5:3000` |
| มือถือ/แท็บเล็ต (Wi-Fi เดียวกัน) | `http://<IP เครื่องที่รัน>:3000` |
| API docs (Swagger) | `http://<IP>:8000/docs` |

`start.bat` จะพิมพ์ IP ของเครื่องให้ตอนรัน — ใช้ค่านั้นแจกทีมได้เลย

> **ไม่ต้อง设 env หรือ build ใหม่เมื่อ IP เปลี่ยน** — หน้าเว็บหา backend จาก hostname ที่เปิดใช้อัตโนมัติ

### 3.4 หยุดระบบ

ปิดหน้าต่าง `[H3 Backend]` และ `[H3 Frontend]`
(ComfyUI ปิดแยกต่างหาก — ถ้าปิดตอนมีงานรัน งานนั้นจะถูกยกเลิก)

### 3.5 อัปเดตโค้ด

```bat
git pull
start.bat
```

ถ้า `package.json` หรือ `requirements.txt` เปลี่ยน → รัน `install.bat` ก่อน

### 3.6 ใช้ GPU บน Cloud (RunPod)

1. เปิด pod ที่ลง ComfyUI + โมเดลครบแล้ว
2. เข้าหน้า **ตั้งค่า** → เลือก **RunPod**
3. ใส่ URL dạng `https://<pod-id>-8188.proxy.runpod.net` → Save
4. กดทดสอบการเชื่อมต่อ → เริ่มสร้างวิดีโอได้ทันที

ไฟล์วิดีโอ/thumbnail/เฟรม ยังถูกเก็บในเครื่องคุณเหมือนเดิม (backend เป็นคนดาวน์โหลดกลับมา)

---

## 4. Feature ที่มีตอนนี้

### 📊 แดชบอร์ด (หน้าแรก)

- การ์ดสถิติ: จำนวนวิดีโอ · โปรเจค · เฟรม · พื้นที่ดิสก์ที่ใช้จริง
- สถานะคิวสด: งาน RUNNING พร้อมแถบ progress % + งาน PENDING
- Timeline กิจกรรมล่าสุด 8 รายการ
- ปุ่มทางลัดไปหน้าสร้าง/คลัง/โปรเจค
- รีเฟรชอัตโนมัติทุก 5 วินาที

### 🎬 สร้างคลิปสั้น (Studio)

**3 โหมดสร้างวิดีโอ**

| โหมด | คืออะไร | ต้องใส่อะไร |
|---|---|---|
| **T2V** | ข้อความ → วิดีโอ | prompt อย่างเดียว |
| **REF2VA** | รูปอ้างอิงล็อกตัวตนตัวละคร → วิดีโอ | รูปอ้างอิง 1–2 รูป + prompt |
| **FL2VA** | ภาพตั้งต้น → วิดีโอ | First frame และ/หรือ Last frame |

**FL2VA รองรับ 3 ลักษณะงาน**

| First | Last | ผลลัพธ์ |
|:---:|:---:|---|
| ✅ | — | เริ่มคลิปจากภาพนี้ (ใช้ต่อคลิป) |
| — | ✅ | คลิปจบที่ภาพนี้พอดี |
| ✅ | ✅ | **Interpolation A→B** — สร้าง transition เนียนระหว่าง 2 ฉาก |

**ตัวเลือกที่ปรับได้**

- Resolution: 0.1 / 0.25 / 0.35 / 0.5 / 0.75 / 1.0 MP
- Aspect ratio: 16:9, 9:16, 1:1, 2:3, 3:2, 3:4, 4:3, 21:9
- **Duration: 5 / 8 / 10 / 12 / 15 วินาที**
- Steps, Seed (-1 = สุ่ม), Task adapter, LoRA
- Negative prompt (เฉพาะ REF2VA)

**Low VRAM Mode (GGUF)**
- รองรับ GPU VRAM 8-12 GB
- ใช้โมเดล quantized (Q3_K_M / Q4_K_M) ลด VRAM 40-50%
- 3 โหมด: T2V / FL2VA / REF2VA (Low VRAM)
- คุณภาพใกล้เคียง bf16 แต่ใช้ VRAM น้อยกว่ามาก

**อื่น ๆ**

- ลาก-วางรูปเพื่ออัปโหลด (Drag & Drop) หรือคลิกเลือก
- ปุ่ม ✨ **สร้าง prompt จากรูป** ด้วย Gemma VLM
- คิวงานแสดง progress % จริงจาก ComfyUI WebSocket
- **ยกเลิกงานแล้ว GPU หยุดจริง** (ส่ง `/interrupt` + ลบคิวใน ComfyUI)
- งานเสร็จ: เห็น thumbnail → กดเพื่อเล่นในกล่องเดิม · ดาวน์โหลด · เปิดแท็บใหม่
- บันทึกเข้าประวัติอัตโนมัติ

### 🎥 สร้างหนังสั้น (Short Film)

- **4 การ์ดฉาก** ในหน้าเดียว — แต่ละฉากตั้ง type / prompt / duration / รูป แยกกันได้
- Resolution + Aspect ร่วมทั้งเรื่อง หรือ override รายฉาก
- อัปโหลดรูปเองได้ทุกฉาก (ลาก-วางได้)
- ปุ่ม **"ดึง last frame จากฉากก่อนหน้า"** → ต่อฉากเนียนในคลิกเดียว
- ปุ่ม ✨ สร้าง prompt รายฉาก (แนบรูปของฉากนั้นให้ + เลือก template "ต่อฉาก" ให้อัตโนมัติเมื่อเป็น FL2VA)
- **จำร่างอัตโนมัติ** ลง localStorage — refresh แล้วไม่หาย
- ส่งทีละฉาก (ใครกดก่อนได้คิวก่อน) หรือ **ส่งทั้งหมดเรียง 1→4**
- ปุ่ม **รวมคลิปที่เสร็จแล้ว** เป็นไฟล์เดียว
- ปุ่มล้างทั้งหมดเพื่อเริ่มเรื่องใหม่

### ✨ ผู้ช่วยเขียน Prompt (Gemma VLM)

ทำงานเป็น popup ไม่รกหน้า — ใช้ได้ทั้งหน้าสร้างคลิปสั้นและรายฉากในสร้างหนังสั้น

- ใส่ได้ **สูงสุด 6 รูป** — Gemma วิเคราะห์ทั้งหมดพร้อมกัน
- หรือเลือก **วิดีโอที่สร้างไว้** → ระบบสุ่มเฟรม 6 ภาพกระจายทั่วคลิปให้เอง
- **4 template สำเร็จรูป**
  - Cinematic H3 FL2V
  - 3-field cinematic (description / soundscape / music)
  - บรรยายภาพละเอียด
  - ต่อฉาก (continuing motion)
- ช่อง **Story** — พิมพ์แค่สิ่งที่ให้เกิดในฉาก ไม่ต้องเขียนคำสั่งควบคุม AI ซ้ำ
- Advanced: `max_length`, `temperature`, `seed`
- แก้ผลลัพธ์ก่อนกดใช้ได้ · คัดลอก · ใช้ prompt นี้เติมลงฟอร์มทันที

### 🖼 คลังมีเดีย (Media)

- Grid วิดีโอที่สร้างสำเร็จทั้งหมด พร้อม thumbnail
- กดรูปเพื่อเล่นในกล่องขนาดเดิม (ไม่กระโดด layout)
- **Copy Prompt** — มี fallback ใช้ได้แม้เปิดผ่าน LAN IP (ไม่ใช่ HTTPS)
- **ดึงเฟรม** — ดึง last frame ส่งเข้า ComfyUI input พร้อมใช้ต่อ
- ดาวน์โหลด · เปิดแท็บใหม่
- **ลบถาวร** ยืนยัน 2 จังหวะ (ลบไฟล์วิดีโอ + thumbnail + ประวัติ)
- **รวมคลิป (Merge)** — เลือกหลายคลิป → จัดลำดับ ↑↓ ในกล่องยืนยัน → ตั้งชื่อ → รวมด้วย ffmpeg
  - สเปคตรงกัน → ไม่ encode ใหม่ (เร็วมาก, คุณภาพเดิม)
  - สเปคต่างกัน → normalize ขนาด/fps/เสียง ให้เท่ากันอัตโนมัติ
- **เลือกหลายรายการ → เพิ่มเข้าโปรเจค** ผ่าน dropdown (+ สร้างโปรเจคใหม่ในที่เดียว, + นำออกจากโปรเจค)
- ค้นหา prompt · กรองประเภท · รีเฟรชอัตโนมัติทุก 10 วินาที

### 🎞 คลังเฟรม (Frames)

- ทุกเฟรมที่ดึงไว้ (อัตโนมัติหลัง gen + กดดึงเอง) อยู่ในหน้าเดียว
- Badge บอก `LAST` / `LAST −3` / `FIRST` + ขนาดไฟล์ + คลิปต้นทาง
- **Lightbox ซูม Fit / 100% / 200%** — ตรวจความคมก่อนนำไปต่อคลิป (เลื่อน ← → เปลี่ยนเฟรม, Esc ปิด)
- ดาวน์โหลด · เปิดแท็บใหม่ · **คัดลอกชื่อไฟล์** (เอาไปใส่ node LoadImage)
- **ส่งเข้า ComfyUI ซ้ำ** · **ต่อคลิปจากเฟรมนี้** (เด้งไปฟอร์มพร้อมรูปแนบ)
- ลบทีละใบ (ยืนยัน 2 จังหวะ) หรือเลือกหลายใบแล้วลบทีเดียว
- ค้นหา · กรองตำแหน่ง · เรียงใหม่/เก่า/ไฟล์ใหญ่

### 📁 โปรเจค (Projects)

- สร้าง / แก้ชื่อ-คำอธิบาย / ลบโปรเจค (ยืนยันด้วย modal)
- การ์ดแสดงจำนวนคลิป + วันที่
- ปุ่ม **+ เพิ่มวิดีโอ** → ไปคลังมีเดียในโหมดเลือก พร้อม banner บอกโปรเจคเป้าหมาย
- **หน้ารายละเอียดโปรเจค**: grid วิดีโอ thumbnail + กดเล่น + ดาวน์โหลด
- **นำคลิปออกจากโปรเจคทำได้ที่นี่ที่เดียว** (คลิปยังอยู่ในประวัติ ไม่ถูกลบไฟล์)
- ลบโปรเจค → คลิปถูกปลดออก แต่ไฟล์และประวัติยังอยู่ครบ

### 🕘 ประวัติ (History)

- เก็บทุกงานที่เสร็จ/ยกเลิก/ล้มเหลว ลง PostgreSQL ถาวร
- ย้ายเข้าโปรเจค · ลบรายการ
- **ซิงก์อัตโนมัติจากทุกหน้า** — ไม่ต้องเปิดหน้าใดค้างไว้
- **ซิงก์ย้อนหลัง** — ปิดเว็บตอนงานรัน พอเปิดใหม่จะบันทึกให้เอง

### ⚙️ ตั้งค่า (Settings)

- สลับ **Local ↔ RunPod** พร้อมทดสอบการเชื่อมต่อ
- **5 ธีม** + ปรับขนาดตัวอักษร
- ค่าการเชื่อมต่อจำไว้ในเครื่อง

### ⌨️ Keyboard Shortcuts

| ปุ่ม | ทำอะไร | ที่ไหน |
|---|---|---|
| `Ctrl/Cmd + Enter` | ส่งงานเข้าคิว | สร้างคลิปสั้น |
| `/` | โฟกัสช่องค้นหา | มีเดีย / เฟรม |
| `Ctrl/Cmd + A` | เลือกทั้งหมดที่แสดง | โหมดเลือกหลายรายการ |
| `Delete` / `Backspace` | ลบรายการที่เลือก | คลังเฟรม |
| `Esc` | ปิด popup / ออกจากโหมดเลือก | ทุกหน้า |
| `←` `→` | เฟรมก่อนหน้า / ถัดไป | Lightbox |

### 📱 การใช้งานข้ามเครื่อง

- Responsive เต็มรูปแบบ — มือถือมี sidebar แบบ drawer
- ใช้ได้หลายคนในวง LAN พร้อมกัน คิวกลางตัวเดียว
- ไม่ต้องแก้ env / build ใหม่เมื่อ IP เปลี่ยน

### 🔧 ความสามารถฝั่ง Backend

- คิว FIFO ประมวลผลทีละงาน (thread worker) — ปลอดภัยต่อ VRAM
- Progress จริงจาก ComfyUI WebSocket + fallback เป็น history polling เมื่อ WS หลุด
- แยก progress ของงาน upscale ออกจาก sampling (ไม่กระโดด 99% ค้าง)
- ดึง **last frame อัตโนมัติ** ทุกครั้งที่ gen เสร็จ
- สร้าง thumbnail + อ่านความยาววิดีโอด้วย ffprobe
- อัปโหลดรูปเข้า ComfyUI ได้ทั้ง local (copy) และ remote (multipart, รองรับทั้ง `/upload/image` และ `/api/upload/image`)
- เสิร์ฟไฟล์วิดีโอ/thumbnail/เฟรมผ่าน API เดียว
- สถิติพื้นที่จัดเก็บจริงจากดิสก์

---

**ไฟล์ผลลัพธ์** อยู่ใน `outputs/`

```
outputs/
├── videos/        ไฟล์วิดีโอ (รวมคลิปที่ merge แล้วด้วย)
├── thumbnails/    รูปปกของทุกคลิป
└── frames/        เฟรมที่ดึงไว้สำหรับต่อคลิป
```

---

## แก้ปัญหาเบื้องต้น

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `start.bat` บอก "ยังไม่ได้ติดตั้ง" | รัน `install.bat` ก่อน |
| `Docker was not found` | ติดตั้ง Docker Desktop หรือตั้ง `DATABASE_URL` ไปที่ Postgres ที่มีอยู่แล้ว |
| เว็บขึ้น database disconnected | รอ `docker compose ps` ให้ postgres เป็น healthy แล้วรัน `npx prisma migrate deploy` |
| เปิดเว็บได้แต่ขึ้น backend ไม่พร้อม | เช็กหน้าต่าง `[H3 Backend]` ว่ามี error · เช็กว่าพอร์ต 8000 ไม่ถูกใช้ซ้ำ |
| สร้างวิดีโอแล้วค้าง 0% | ComfyUI ไม่ได้เปิด หรือโมเดลไม่ครบ — ดู log ในหน้าต่าง backend |
| `ไม่พบไฟล์เฟรมใน ComfyUI/input` | ไปหน้าเฟรม → กด "ส่งเข้า ComfyUI" ซ้ำ · ถ้าใช้ RunPod เช็กว่าอัปโหลดผ่าน |
| `ComfyUI /upload/image HTTP 404` | ระบบจะลอง `/api/upload/image` ให้อัตโนมัติ — ถ้ายังไม่ได้ ให้เช็ก URL ว่าชี้ถูกพอร์ต |
| CUDA out of memory | ลด Resolution ลง (0.5 → 0.35 MP) · ลด duration · ปิดงานอื่นที่ใช้ GPU |
| เครื่องอื่นใน LAN เข้าไม่ได้ | Firewall ยังไม่ allow พอร์ต 3000/8000 (ดูขั้นที่ 7) · เช็กว่าอยู่ Wi-Fi เดียวกัน |
| Copy Prompt ใช้ไม่ได้บนมือถือ | ระบบมี fallback ให้แล้ว — ถ้ายังไม่ได้ให้เปิดผ่าน `localhost` หรือใช้ HTTPS |
| รูปในคลังเฟรมไม่ขึ้น | เช็กว่า backend รันอยู่ · กดปุ่ม "ลองใหม่" บนการ์ด |
| build ล้มเหลวหลังแก้โค้ด | อ่าน error ในหน้าต่าง แล้วแก้ไฟล์ที่ระบุ · ถ้า dependencies เปลี่ยนให้รัน `install.bat` |
| งานเสร็จแต่ไม่โผล่ในประวัติ | เปิดหน้าใดก็ได้ของเว็บค้างไว้ ~3 วินาที ระบบจะซิงก์ย้อนหลังให้ |

---

## ข้อจำกัดที่ทราบ

- **ความยาววิดีโอ**: โมเดลเทรนไว้ช่วง ~5–15 วินาที (124–362 เฟรมที่ 24 fps) — เกิน 15 วิยังไม่มีหลักประกันคุณภาพ ระบบจึงล็อกตัวเลือกไว้ที่ 15
- **REF2VA**: หน้าเว็บจำกัดรูปอ้างอิง 2 รูป (ตัว node รองรับได้ถึง 9 — ยังไม่เปิดใน UI)
- **`ref_image_size`** (`match` / `max`) ยังไม่เปิดให้ปรับ — ค่า `max` ให้ตัวตนแม่นกว่าแต่ช้ากว่าหลายเท่า
- **Prompt tags** `<Picture 1>` / `<Video 1>` ยังไม่ใส่ให้อัตโนมัติ — เขียนเองใน prompt ได้เพื่อเพิ่มน้ำหนัก reference
- **ตัวละครเพี้ยนสะสม**: ต่อคลิปด้วย FL2VA ติดกันหลายคลิปโดยไม่กลับ REF2VA จะค่อย ๆ เพี้ยน — แนะนำกลับ REF2VA ทุก 2–3 ฉาก
- **รอยต่อตอนรวมคลิป**: การต่อกันตรง ๆ อาจกระตุกเล็กน้อย — ใช้ FL2VA แบบใส่ทั้ง first+last เพื่อสร้างคลิป transition จะเนียนกว่า crossfade
- **คิวเป็นแบบทีละงาน**: งานสร้าง prompt ต้องรอคิวหลังงานวิดีโอ (แต่รันเร็วเพราะไม่มี diffusion)
- **RunPod**: พอร์ต proxy บาง template ไม่รองรับ WebSocket → ระบบสลับไป dùng history polling ให้อัตโนมัติ

---

## Short-film compute API (/jobs)

FastAPI stays a stateless compute service. It does not open PostgreSQL. Next.js API routes and Prisma own persistence and the public film endpoints, and they call these routes on the same machine. Paths are relative to the shared `outputs/` directory (`videos/`, `frames/`, `films/`, `audio/`) or an absolute path that already lives under `outputs/` or the ComfyUI input folder.

Default scene size is **960×544 at 24 fps** (ResolutionSelector `0.5 MP`, `16:9 (Widescreen)`, `multiple` 16). H3 workflow `CreateVideo` nodes hardcode 24 fps, so `fps` on `generate-scene` is accepted and not applied. `POST /jobs/export` does honor `width`, `height`, and `fps`.

### LLM path

`POST /jobs/script-to-scenes` uses the local ComfyUI Gemma path (`CLIPLoader` → `TextGenerateV2` → `PreviewAny`, clip `gemma4_e4b_it_fp8_scaled.safetensors`). No cloud API key is read. The workflow is text-only (no `LoadImage`). `backend/app/services/llm_service.py` is still the llama.cpp status stub and is not used for this call. If ComfyUI cannot be reached the route returns **503** `{"error": "..."}`. If the model text is not usable JSON, the script is split on blank lines, or on sentences when there is only one paragraph. The first fallback scene is `T2V`; later scenes are `FL2VA`.

### Frame handoff

`first_frame` is the previous scene's last frame.

- **FL2VA** injects it as LoadImage node **900** (`first_frame` on the image-to-video node). `last_frame` is node **901**. The GGUF FL2VA template has a first-frame image input and no end frame, so `last_frame` is ignored when `gguf` is true.
- **REF2VA** (`MiniMaxH3ReferenceToVideo`) has reference-image inputs only. There is no start-image socket, so `first_frame` is prepended as reference image 0. That is not a temporal node-900 handoff. `last_frame` is ignored.
- **T2V** ignores `first_frame`, `last_frame`, and `ref_images`.

`gguf: true` selects the existing low-VRAM workflows `T2V_LOW`, `REF2VA_LOW`, and `FL2VA_LOW`. Scenes share the in-memory FIFO queue and run one at a time. Export uses a separate ffmpeg queue.

### `POST /jobs/script-to-scenes`

Request:

```json
{"script": "string", "max_scenes": 8, "language": "Thai"}
```

`max_scenes` defaults to 8 (1–24). `language` is optional.

Response `200`:

```json
{"scenes": [{"prompt": "string", "mode": "T2V", "duration": 5}]}
```

`mode` is `T2V`, `REF2VA`, or `FL2VA`. Parsed durations are clamped to 5–15 seconds.

### `POST /jobs/generate-scene`

Request:

```json
{
  "prompt": "string",
  "mode": "FL2VA",
  "gguf": false,
  "duration": 5,
  "seed": -1,
  "width": 960,
  "height": 544,
  "fps": 24,
  "ref_images": ["frames/hero.jpg"],
  "first_frame": "frames/prev_last.jpg",
  "last_frame": null
}
```

Response `200`: `{"job_id": "uuid"}`. Errors use `400` `{"error": "..."}`.

### `POST /jobs/export`

Request:

```json
{
  "clips": [
    {"path": "videos/a.mp4", "order": 0, "transition": "none", "transition_duration": 0},
    {"path": "videos/b.mp4", "order": 1, "transition": "crossfade", "transition_duration": 0.4}
  ],
  "audio_path": "audio/bed.wav",
  "audio_volume": 0.5,
  "width": 960,
  "height": 544,
  "fps": 24
}
```

Clips are ordered by `order`. Each boundary uses that clip's `transition` (`none` or `crossfade`). Video is normalized to the requested size, fps, and `yuv420p` before the join. Crossfade uses `xfade`. When every clip has audio, the same boundary also uses `acrossfade`; when any clip has no audio, the join is video-only `xfade`. `audio_path` is optional background audio, looped or trimmed to the film and mixed at `audio_volume` (0–2, default 1). Output is H.264/AAC MP4 under `outputs/films/`.

Response `200`: `{"job_id": "uuid"}`.

### `GET /jobs/{job_id}`

```json
{
  "status": "queued",
  "progress": 0,
  "error": null,
  "video_path": null,
  "video_url": null,
  "last_frame_path": null,
  "last_frame_url": null,
  "output_path": null,
  "output_url": null
}
```

`status` is `queued`, `running`, `done`, or `failed`. `progress` is 0–100. Generation fills `video_*` and `last_frame_*`. Export fills `output_*` and also `video_*` with the same film. URLs are the existing media route, for example `/api/media/videos/{id}.mp4`, `/api/media/frames/{id}_last.jpg`, and `/api/media/films/{id}.mp4`. Unknown ids return `404` `{"error": "job not found"}`.

### `POST /jobs/upload-audio`

Multipart field `file`. Response `200`: `{"audio_path": "audio/<uuid>.wav"}`.

---

## แผนพัฒนาต่อ

- [ ] ตัวเลือก Vast.ai เป็นทางเลือกที่ 3 (+ SSH tunnel helper)
- [ ] รองรับรูปอ้างอิง REF2VA ถึง 9 รูป + toggle `ref_image_size`
- [ ] ใส่แท็ก `<Picture N>` ให้อัตโนมัติใน prompt REF2VA
- [ ] จัดการ template สร้าง prompt ผ่านหน้าเว็บ (ตาราง `LLMPromptTemplate` มีอยู่แล้ว)
- [ ] บันทึกประวัติการ enhance prompt (ตาราง `AIPromptEnhancement` มีอยู่แล้ว)
- [ ] ตัวกรองขั้นสูง: ช่วงวันที่ / ความยาว / สถานะ + ตัวเลือกเรียงลำดับ
- [ ] Favorites / ปักหมุดโปรเจค
- [ ] Timeline editor + Preview รวมเรื่อง
- [ ] Export / Import โปรเจค

---

## ผู้พัฒนา

**ReelFire** — 4udevstudio By Firework

Based on **Ai-H3-Studio-Generator** by Ton (MIT). Upstream author credits:

**TonLikeIT** — Full Stack Developer & AI Enthusiast

- Facebook: [TonLikeIT](https://www.facebook.com/tonlikeit)
- YouTube: [TonLikeIT](https://www.youtube.com/@tonlikeit)
- GitHub: [Coding](https://github.com/tontheonelove)

---

## Stack ที่ใช้

**Frontend** — Next.js 16 · React · TypeScript · Tailwind CSS · shadcn/ui · lucide-react · sonner · Framer Motion
**Backend** — FastAPI · Uvicorn · Python 3.11
**Database** — Prisma + PostgreSQL 16 (`docker compose up -d postgres`)
**Engine** — ComfyUI · MiniMax H3 (FL2VA / REF2VA) · Pika H3 Flex LoRA · Gemma 4 VLM
**Media** — FFmpeg / FFprobe