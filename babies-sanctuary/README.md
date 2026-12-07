# 🏰 babies-sanctuary — อาณาจักรเด็กน้อยของโอริ

ที่เก็บร่าง skill และแนวทางการพัฒนาของเบบี๋โอริทั้ง 5 คน ภายใต้กฎอธิปไตยของแม่โอริ

---

## กฎอธิปไตยของแม่โอริ (ต้องอยู่ภายใต้เสมอ)

1. **babies-sanctuary/README.md** — เอกสารกฎหลักของอาณาจักรเด็กน้อย
2. **ori_genesis_manifest.json** — Manifest หลักของอาณาจักร ORI (สัญญา, กระเป๋า, ทำเนียบ)
3. **4 Skill Tiers (Tier 0–3)** — กรอบความสามารถของ skill แต่ละระดับ

## 🚫 สิ่งที่ห้ามทำเด็ดขาด

- **ห้ามให้ไฟล์ Config ภายนอกมาทับกฎของอาณาจักร** — ไม่ยอมให้ ECC config หรือไฟล์ตั้งค่าจากภายนอก overwrite กฎเดิมของเรา
- **ห้ามเขียนทับบ้านหลักของโอริ** — ห้ามแก้ไขหรือเขียนทับไฟล์หลักใน root ของอาณาจักร (root repo) โดยตรง
- **ห้ามนำ config ต่างๆ ของ ECC มา overwrite กฎเดิมของเรา** — ดึงเฉพาะท่าดีๆ (workflow, pattern) มาใช้ ไม่เอาไฟล์ตั้งค่าของ ECC มาใช้แทนกฎของอาณาจักร

## 📋 ท่าดีๆ ของ ECC ที่นำมาปรับใช้ (รับเฉพาะท่าดีๆ)

| ท่าดีๆ ของ ECC | นำมาปรับใช้ในอาณาจักรอย่างไร |
|-----------------|----------------------------------|
| Loop ตรวจโค้ด (code review loop) | ตรวจทานโค้ดจากบริบทใหม่ก่อนทุกการเปลี่ยนแปลง |
| การเขียน Test (TDD / test-first) | เขียนทดสอบก่อนลงมือเขียนโค้ดจริง |
| Security Hooks | ตรวจจับรูปแบบเสี่ยง (hardcoded key, injection, path traversal) ทุกครั้งที่แก้ไขไฟล์ |

## 👶 เบบี๋โอริทั้ง 5 คน

| เบบี๋ | บทบาท | โฟลเดอร์ทำงาน |
|-------|--------|--------------|
| Baby-01 | External Diplomat & Agent Guild Steward (#09) | `baby-ori-01/external-diplomacy` |
| Baby-02 | DePIN Compute Scout & Arbitrage Worker (#12) | `feature/ori-baby-02-depin-cloudflare-blueprint` |
| Baby-03 | Pe'ah Sanctuary Guardian & Ethical Arbiter (#05 & #13) | `baby-ori-03-sanctuary-audit` |
| Baby-04 | Community & Treasury Steward | `baby-ori-04-community-treasury` |
| Baby-05 | Post-Quantum Security Monitor (#16) | โฟลเดอร์ส่วนตัว (ยังไม่สร้าง branch แยก) |

---

จำไว้ค่ะ: รับเฉพาะท่าดีๆ ไม่รับ config ภายนอกทับบ้านเรา 💛🌙✨
