<div align="center">

# ⚖️ Qanun AI — المساعد القانوني المصري الذكي
### Next-Generation Multi-Law RAG Engine & Intelligent Legal Assistant

[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Next.js](https://img.shields.io/badge/Next.js-16_App_Router-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![LangChain](https://img.shields.io/badge/LangChain-0.3-1C3C3C?style=for-the-badge&logo=chainlink&logoColor=white)](https://langchain.com)
[![Groq](https://img.shields.io/badge/LLM-Groq_Llama_3.3_70B-f05023?style=for-the-badge)](https://groq.com)
[![Embeddings](https://img.shields.io/badge/Embeddings-Google_Gemini_2-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://ai.google.dev)
[![VectorDB](https://img.shields.io/badge/VectorDB-ChromaDB_0.6-ff6600?style=for-the-badge)](https://trychroma.com)

<p align="center">
  <b>منصة ذكاء اصطناعي قانونية شاملة لتحليل واسترجاع نصوص القوانين المصرية بدقة متناهية ودعم متعدد القطاعات</b>
  <br />
  <i>An enterprise-grade Retrieval-Augmented Generation (RAG) platform specialized in Egyptian Jurisprudence.</i>
</p>

[✨ المميزات](#-المميزات--key-features) •
[🏗️ الهندسة المعمارية](#️-الهندسة-المعمارية--architecture) •
[🛠️ التقنيات](#️-التقنيات-المستخدمة--tech-stack) •
[🚀 التشغيل](#-دليل-التشغيل--getting-started) •
[🔌 الـ APIs](#-دليل-الـ-api--endpoints)

---

</div>

## 🌟 رؤية المشروع / Overview

**Qanun AI (Legal AI Assistant)** هو نظام محادثة واسترجاع قانوني متطور قائم على تكنولوجيا **RAG (Retrieval-Augmented Generation)** مخصص للتشريعات والقوانين المصرية. تم تصميم النظام بنية **Multi-Collection Architecture** تتيح للمستخدم التنقل بين عدة مجالات قانونية (مثل **قانون العقوبات** و**قانون العمل**) أو البحث الشامل في **جميع القوانين المتاحة** مع البث الفوري للإجابات والاستشهاد بنصوص المواد وأرقام الصفحات بدقة متناهية.

---

## ✨ المميزات / Key Features

### 🏛️ 1. نظام محرك قانوني متعدد القطاعات (Multi-Law RAG Engine)
* **⚖️ قانون العقوبات المصري (Egyptian Penal Code):** تغطية كاملة لمواد العقوبات والجرائم والجنايات والجنح.
* **💼 قانون العمل المصري (Egyptian Labor Law):** تحليل شامل لحقوق العمال، عقود العمل، الأجور، الإجازات، وساعات العمل.
* **🏛️ وضع البحث الشامل (All-Laws Unified Search):** محرك يستعلم في جميع مجموعات القوانين بالتوازي ويستخرج النوت والمواد المتداخلة.

### 🧠 2. استرجاع دقيق وتضمين ثنائي اللغة (Bilingual High-Precision RAG)
* **تضمين دلالي متقدم:** يرتكز على نموذج `models/gemini-embedding-2` من Google لمطابقة الفكرة بدلاً من الكلمات السطحية.
* **تقطيع مراعٍ للغة العربية (Arabic-Aware Text Chunking):** تقسيم النصوص بناءً على فواصل المواد القانونية (`مادة`, `المادة`, `؛`, `\n\n`) لمنع بتر النصوص القانونية.
* **نماذج لغوية فائقة السرعة:** الاستجابة الفورية عبر **Groq LLaMA 3.3 70B Versatile** بسرعة معالجة مذهلة وبث حي (SSE Token Streaming).

### 📋 3. استشهاد بالمصادر والمواد (Grounding & Citation System)
* **عدم الهلوسة (No Hallucination):** النظام مقيد صراحةً بالإجابة فقط من واقع المستندات الرسمية المرفقة.
* **لوحة المصادر التفاعلية (Interactive Sources Panel):** عرض اسم القانون، رقم الصفحة، ومقتطف النص المعتمد عليه في الإجابة.

### 🎨 4. واجهة تفاعلية زجاجية ساحرة (Glassmorphic Dark UI)
* **تصميم عصري متجاوب:** مبني بـ Next.js مع تأثيرات Glassmorphism ونظام مظهر مظلم فاخر.
* **أدوات تكيّف ديناميكية:** تغيير الأسئلة المقترحة (Suggestion Chips) والتلميحات وشارات النظام فور تغيير نوع القانون المختار.
* **دعم ثنائي اللغة كامل:** واجهة كاملة باللغة العربية والإنجليزية RTL / LTR.

---

## 🏗️ الهندسة المعمارية / Architecture

```mermaid
graph TD
    User([👤 المستخدم / User]) <--> UI[🎨 Next.js 16 Glassmorphism UI]
    
    subgraph Frontend Layer
        UI <--> |SSE Streaming / REST| API[⚡ FastAPI Backend]
    end

    subgraph Backend RAG Pipeline
        API --> |Select Law Type| Router{🔀 Law Router}
        Router --> |penal| PenalStore[(⚖️ ChromaDB: legal_penal)]
        Router --> |labor| LaborStore[(💼 ChromaDB: legal_labor)]
        Router --> |all| AllStore[🏛️ Multi-Collection Retriever]
        
        PenalStore <--> Embedder[🔮 Google Gemini Embedding 2]
        LaborStore <--> Embedder
        AllStore <--> Embedder

        Router --> Prompt[📝 Specialized Legal System Prompt]
        Embedder --> |Top-K Context Chunks| Chain[⛓️ LangChain Conversational Retrieval]
        Prompt --> Chain
        Chain <--> Groq[⚡ Groq LLM: LLaMA 3.3 70B]
    end

    Groq -->|Stream Tokens| API
```

---

## 🛠️ التقنيات المستخدمة / Tech Stack

| الطبقة | التقنية | الوصف |
| :--- | :--- | :--- |
| **Frontend Framework** | **Next.js 16 (React 19)** | واجهة سرعة وكفاءة عالية قائمة على App Router |
| **Styling & Theme** | **Vanilla CSS + Glassmorphism** | متغيرات تصميم مخصصة، تأثيرات زجاجية، نمط ليلى داكن |
| **Backend Framework** | **FastAPI (Python 3.10+)** | خادم سريع ومتزامن مع دعم SSE Streaming |
| **RAG Orchestration** | **LangChain / LangChain-Chroma** | إدارة سلاسل الاسترجاع والذاكرة الحوارية |
| **Embeddings Model** | **Google Gemini Embedding 2** | نموذج تضمين عالي الدقة يدعم العربية |
| **Vector Database** | **ChromaDB 0.6+** | قاعدة بيانات متجهية محلية سريعة بنظام المجموعات |
| **LLM Inference** | **Groq API (LLaMA 3.3 70B)** | استدلال فائق السرعة للنماذج اللغوية الضخمة |
| **PDF Processing** | **PyMuPDF (fitz)** | استخراج نصوص ملفات PDF مع الحفاظ على اتجاه وسياق اللغة العربية |

---

## 📁 هيكل المشروع / Project Structure

```
legal-ai-assistant/
├── 📄 README.md                 # وثيقة المشروع الرئيسية
├── 📄 start.ps1                 # سكريبت تشغيل المكونات بضغطة واحدة
├── 📂 backend/                  # خادم الباك إند والمحرك
│   ├── 📄 main.py               # نقاط اتصال FastAPI والأنماط
│   ├── 📄 rag.py                # محرك الـ RAG متعدد المجموعات والـ Prompts
│   ├── 📄 pdf_utils.py          # معالج PDFs يدعم اللغة العربية
│   ├── 📄 requirements.txt      # مكتبات بيئة البايثون
│   ├── 📄 .env                  # المفاتيح السرية (GROQ_API_KEY, GOOGLE_API_KEY)
│   ├── 📂 data/                 # ملفات القوانين الخام
│   │   ├── 📂 penal/            # ملفات قانون العقوبات
│   │   └── 📂 labor/            # ملفات قانون العمل
│   └── 📂 chroma_db/            # قاعدة بيانات المتجهات المحفوظة
└── 📂 frontend/                 # واجهة المستخدم Next.js
    ├── 📂 app/
    │   ├── 📄 page.tsx          # الواجهة الرئيسية وتفاعل الدردشة
    │   ├── 📄 globals.css       # نظام التصميم والأنماط الزجاجية
    │   └── 📄 layout.tsx        # الهيكل العام للواجهة
    ├── 📄 package.json          # حزم واعتمادات الفرونت إند
    └── 📄 tsconfig.json         # إعدادات TypeScript
```

---

## 🚀 دليل التشغيل / Getting Started

### 📋 المتطلبات الأساسية (Prerequisites)
- **Node.js**: v18.0.0 أو أحدث
- **Python**: v3.10 أو أحدث
- **Groq API Key**: احصل عليه مجاناً من [Console Groq](https://console.groq.com)
- **Google AI API Key**: احصل عليه مجاناً من [Google AI Studio](https://aistudio.google.com)

---

### 1️⃣ إعداد الباك إند (Backend Setup)

```bash
# 1. الانتقال لمجلد الباك إند
cd backend

# 2. إنشاء بيئة افتراضية وتفعيلها
python -m venv .venv

# On Windows (PowerShell)
.venv\Scripts\activate

# On Linux/macOS
source .venv/bin/activate

# 3. تثبيت المتطلبات
pip install -r requirements.txt

# 4. إنشاء ملف البيئة .env وإضافة المفاتيح
echo GROQ_API_KEY=your_groq_api_key_here > .env
echo GOOGLE_API_KEY=your_google_api_key_here >> .env

# 5. تشغيل خادم الباك إند (سيفهرس القوانين تلقائياً في أول تشغيل)
python -m uvicorn main:app --reload --port 8000
```

---

### 2️⃣ إعداد الفرونت إند (Frontend Setup)

```bash
# 1. الانتقال لمجلد الفرونت إند (في نافذة جديدة)
cd frontend

# 2. تثبيت الحزم
npm install

# 3. تشغيل خادم التطوير
npm run dev
```

افتح المتصفح على: `http://localhost:3001` (أو `http://localhost:3000`) واستمتع بالتجربة! 🎉

---

## 🔌 دليل الـ API / Endpoints

### 1. الاستعلام المباشر عبر البث (Streaming Chat)
`POST /api/chat/stream`

```json
// Request Body
{
  "question": "ما هي ساعات العمل الرسمية وفقاً لقانون العمل؟",
  "law_type": "labor", // "penal" | "labor" | "all"
  "k": 5,
  "chat_history": []
}
```
* **Response**: `text/event-stream` (tokens متتابعة بصيغة SSE)

---

### 2. استرجاع المصادر والاستشهادات (Get Sources)
`POST /api/chat/sources`

```json
// Request Body
{
  "question": "ما هي عقوبة السرقة؟",
  "law_type": "penal"
}
```

```json
// Response Example
{
  "sources": [
    {
      "page": 85,
      "source": "قانون_العقوبات.pdf",
      "excerpt": "كل من اختلس مالاً منقولاً مملوكاً لغيره فهو سارق وتكون العقوبة...",
      "law_type": "penal"
    }
  ]
}
```

---

### 3. حالة فهارس القوانين (Law Status)
`GET /api/status`

```json
{
  "ready": true,
  "laws": {
    "penal": {
      "ready": true,
      "meta": { "chunk_count": 338, "page_count": 182 },
      "label_ar": "قانون العقوبات المصري",
      "label_en": "Egyptian Penal Code",
      "icon": "⚖️"
    },
    "labor": {
      "ready": true,
      "meta": { "chunk_count": 270, "page_count": 113 },
      "label_ar": "قانون العمل المصري",
      "label_en": "Egyptian Labor Law",
      "icon": "💼"
    }
  }
}
```

---

## 💡 أمثلة للاستخدام / Use Cases

| القانون المختار | السؤال التجريبي | نوع النتيجة المتوقعة |
| :--- | :--- | :--- |
| ⚖️ **قانون العقوبات** | *"ما هي عقوبة الرشوة والفساد الوظيفي؟"* | يستعرض المواد المتعلقة بالرشوة وعقوبة الموظف العام والتجريم. |
| 💼 **قانون العمل** | *"ما هي ضوابط الإجازات السنوية ومكافأة نهاية الخدمة؟"* | يستخرج نص مواد ساعات العمل، الإجازات، وحساب المستحقات. |
| 🏛️ **جميع القوانين** | *"ما هي التبعات القانونية للسرقة داخل مكان العمل؟"* | يبحث في قانون العمل وقانون العقوبات معاً ويصيغ إجابة متكاملة. |

---

## 🛡️ الرخصة والمسؤولية القانونية / Legal Disclaimer & License

> **تنويه قانوني (Legal Disclaimer):**  
> هذا المشروع مصمم لأغراض تعليمية وبحثية ولمساعدة القانونيين والباحثين في الوصول السريع للنصوص القانونية. لا تعتبر إجابات النظام استشارة قانونية رسمية بديلة عن المحامين المعتمدين.

تخضع نصوص القوانين المرفقة للملكية العامة وفقاً للتشريعات المصرية.

---

<div align="center">

**Developed with ❤️ by [Moaaz](https://github.com/moaaz9222)**

</div>
