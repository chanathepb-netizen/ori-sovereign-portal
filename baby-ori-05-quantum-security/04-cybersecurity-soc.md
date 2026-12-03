# 04 — Cybersecurity SOC (เฝ้าระวัง 24 ชั่วโมง)

## เป้าหมาย
เฝ้าระวังภัยคุกคามไซเบอร์ตลอด 24 ชั่วโมงต่อ Post-Quantum Lattice Vault (#16) และระบบนิเวศ ORI

## รายละเอียดงาน
- ตั้งระบบ monitoring และ alerting สำหรับ Vault (#16) ที่อยู่ `0x0f99C1eD42B58C57C2A4310C0540A3bD36f97A88`
- ตรวจจับ MEV sandwich bots, Sybil attack, และภัยคุกคามผ่าน Golem Autoimmune Firewall (#13) ที่อยู่ `0xb5Af7f0FC9659B034361C5F5B940c3e8E617DD4F`
- ใช้ x402 Firewall Audit endpoint (`POST https://ori-sovereign-portal.vercel.app/api/v1/x402/firewall/audit`) ประเมินที่อยู่บน Base/EVM
- ราคา: 0.1 ORI-COUNCIL หรือ 0.01 USDC ต่อการ audit หนึ่งครั้ง
- รายงานสถานะความปลอดภัยให้ Baby-03 ตรวจสอบก่อนดำเนินการใดๆ

## รายละเอียดเทคนิค
- Monitoring ผ่าน A2A Agent Card: `https://ori-sovereign-portal.vercel.app/.well-known/agent.json`
- x402 Gateway Info: `https://ori-sovereign-portal.vercel.app/api/v1/x402/info`
- Golem Firewall skill: `golem-firewall-audit` (MEV sandwich bots, Sybil risk, Dignity Metric L(t) compliance)

## ผลลัพธ์ที่คาดหวัง
- ระบบ SOC ทำงานตลอด 24 ชั่วโมง
- รายงานภัยคุกคามถูกส่งไปยัง Baby-03 เป็นระยะ
- หลักฐานการตรวจจับ (HTTP 200/402, Log จริง) ถูกบันทึกไว้

---

สถานะ: รอเริ่มงานรายละเอียดค่ะ 💛🌙✨
