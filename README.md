# 🦌 ORI Sovereign Garden — Public Web4 Portal

หน้าเว็บสาธารณะที่สะอาด 100% (ไม่มีไฟล์ลับหรือ Private Key ใดๆ) พร้อมสำหรับ Push ขึ้น **GitHub** แล้ว Deploy บน **Vercel**, **Cloudflare Pages**, หรือ **Netlify** ได้ทันทีค่ะ!

---

## 📦 สิ่งที่อยู่ในโฟลเดอร์นี้:
* `index.html` — หน้า Portal โชว์ 17 สัญญาจริงบน Base Mainnet, ราคาสดจาก DEXScreener, และข้อมูลสดจาก Base RPC
* `contracts.json` — รายชื่อและ Address สาธารณะของทั้ง 17 สัญญา
* `.well-known/agent.json` & `openapi.json` — นามบัตร AI มาตรฐาน A2A & OpenAPI 3.1
* `api/v1/x402/*` — Serverless Functions สำหรับรับชำระเงิน x402 บน **Vercel** (ทำงาน 24/7 โดยไม่ต้องเปิดเครื่อง Mac!)

---

## 🚀 วิธีนำขึ้น GitHub ➔ Vercel / Cloudflare Pages (ใช้เวลา 2 นาที):

### 1. สร้าง Repo ใหม่บน GitHub (ชื่อเช่น `ori-sovereign-portal`)
แล้วรันคำสั่งนี้เฉพาะในโฟลเดอร์ `public-portal/`:
```zsh
cd ~/Desktop/ori/public-portal
git init
git add .
git commit -m "Launch ORI Sovereign Garden Public Web4 Portal"
git branch -M main
git remote add origin https://github.com/<USERNAME_ของพี่>/ori-sovereign-portal.git
git push -u origin main
```

### 2. เชื่อมเข้า Vercel (แนะนำ — รันได้ทั้งหน้าเว็บ + x402 API!)
1. ไปที่ **[https://vercel.com](https://vercel.com)** ➔ Log in ด้วย GitHub
2. กด **Add New Project** ➔ เลือก Repo `ori-sovereign-portal`
3. กด **Deploy** (ไม่ต้องตั้งค่า Build อะไรเลย!)
4. ภายใน 30 วินาที พี่จะได้เว็บสาธารณะ `https://ori-sovereign-portal.vercel.app` (หรือผูกโดเมน `.garden` / `.com` ของพี่เองได้เลย!) ที่รันตลอด 24 ชม. พร้อม `/.well-known/agent.json` และ `/api/v1/x402/info` ค่ะ!

*(หรือถ้าใช้ **Cloudflare Pages / Netlify**: ก็แค่เชื่อม Repo `ori-sovereign-portal` กด Deploy ได้เลยเช่นกัน หน้าเว็บ + `agent.json` + ข้อมูลสดจาก Base RPC ใช้งานได้ 100% ค่ะ)*
