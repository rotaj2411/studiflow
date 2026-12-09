// ============================================================================
// StudiFlow • Study Run (משחקי למידה תלת-ממד)
// Interactive 3D Subway-Surfers-style educational runner with Three.js,
// private per-user study materials vault, AI question generation, and rewards.
// ============================================================================

(function () {
    'use strict';

    // ------------------------------------------------------------------------
    // 1. PRIVATE PER-USER STORAGE (IndexedDB + localStorage fallback)
    // ------------------------------------------------------------------------
    const DB_NAME = 'studiflow_studyrun_private_v1';
    const DB_STORE = 'materials';
    const DB_VERSION = 1;
    const GARDEN_PREFIX = 'studiflow_garden_v1_';

    function getUserKey() {
        const p = (typeof appData !== 'undefined' && appData.profile) ? appData.profile : {};
        const rawId = (p.studentId || '').trim();
        const rawName = (p.fullName || '').trim().toLowerCase();
        const raw = rawId ? `id_${rawId}` : (rawName ? `name_${rawName}` : 'guest');
        // Simple deterministic safe key
        let hash = 0;
        for (let i = 0; i < raw.length; i++) {
            hash = ((hash << 5) - hash) + raw.charCodeAt(i);
            hash |= 0;
        }
        return `${raw.replace(/[^a-zA-Z0-9_\u0590-\u05FF]/g, '_')}_${Math.abs(hash)}`;
    }

    function openVaultDB() {
        return new Promise((resolve, reject) => {
            if (!window.indexedDB) return reject(new Error('IndexedDB unavailable'));
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(DB_STORE)) {
                    const store = db.createObjectStore(DB_STORE, { keyPath: 'storageKey' });
                    store.createIndex('by_user', 'userKey', { unique: false });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
        });
    }

    async function loadUserMaterials(userKey) {
        try {
            const db = await openVaultDB();
            return await new Promise((resolve, reject) => {
                const tx = db.transaction(DB_STORE, 'readonly');
                const idx = tx.objectStore(DB_STORE).index('by_user');
                const req = idx.getAll(userKey);
                req.onsuccess = () => resolve((req.result || []).sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0)));
                req.onerror = () => reject(req.error);
            });
        } catch (e) {
            try {
                const raw = localStorage.getItem(`sr_materials_${userKey}`);
                return raw ? JSON.parse(raw) : [];
            } catch (_) {
                return [];
            }
        }
    }

    async function saveUserMaterial(item) {
        try {
            const db = await openVaultDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(DB_STORE, 'readwrite');
                tx.objectStore(DB_STORE).put(item);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (e) {
            try {
                const list = await loadUserMaterials(item.userKey);
                const idx = list.findIndex(x => x.id === item.id);
                if (idx >= 0) list[idx] = item; else list.push(item);
                localStorage.setItem(`sr_materials_${item.userKey}`, JSON.stringify(list));
            } catch (_) {}
        }
    }

    async function deleteUserMaterial(userKey, id) {
        const storageKey = `${userKey}::${id}`;
        try {
            const db = await openVaultDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(DB_STORE, 'readwrite');
                tx.objectStore(DB_STORE).delete(storageKey);
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            });
        } catch (e) {
            try {
                const raw = localStorage.getItem(`sr_materials_${userKey}`);
                if (raw) {
                    const filtered = JSON.parse(raw).filter(x => x.id !== id);
                    localStorage.setItem(`sr_materials_${userKey}`, JSON.stringify(filtered));
                }
            } catch (_) {}
        }
    }

    function loadUserGarden() {
        const key = GARDEN_PREFIX + getUserKey();
        try {
            const val = parseInt(localStorage.getItem(key) || '0', 10);
            return isNaN(val) ? 0 : Math.max(0, val);
        } catch (e) {
            return 0;
        }
    }

    function addFlowersToGarden(delta) {
        if (!delta || delta <= 0) return loadUserGarden();
        const key = GARDEN_PREFIX + getUserKey();
        const next = loadUserGarden() + delta;
        try { localStorage.setItem(key, String(next)); } catch (e) {}
        if (typeof appData !== 'undefined') {
            appData.gardenFlowers = next;
            if (typeof persistAppData === 'function') persistAppData();
        }
        return next;
    }

    // ------------------------------------------------------------------------
    // 2. FILE PARSING (PDF, PPTX, DOCX, Images, TXT/MD/CSV)
    // ------------------------------------------------------------------------
    function formatFileSize(bytes) {
        if (!bytes) return '';
        if (bytes < 1024) return `${bytes} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }

    function extractXmlText(xmlString) {
        const doc = new DOMParser().parseFromString(xmlString, 'application/xml');
        const nodes = doc.getElementsByTagName('*');
        const chunks = [];
        for (let i = 0; i < nodes.length; i++) {
            const n = nodes[i];
            const local = n.localName || n.nodeName;
            if (local === 't' || local === 'p') {
                if (local === 't' && n.textContent) {
                    chunks.push(n.textContent);
                } else if (local === 'p' && chunks.length && chunks[chunks.length - 1] !== '\n') {
                    chunks.push('\n');
                }
            }
        }
        return chunks.join(' ').replace(/\s*\n\s*/g, '\n').replace(/[ \t]+/g, ' ').trim();
    }

    async function parseStudyFile(file) {
        const maxBytes = 15 * 1024 * 1024;
        if (file.size > maxBytes) {
            throw new Error(`הקובץ "${file.name}" גדול מ-15MB.`);
        }
        const lower = file.name.toLowerCase();

        // Plain text / Markdown / CSV
        if (file.type.startsWith('text/') || /\.(txt|md|csv)$/i.test(lower)) {
            const text = await file.text();
            return {
                kind: 'text',
                extractedText: text,
                inlineData: null,
                metaInfo: `טקסט • ${text.length.toLocaleString()} תווים`
            };
        }

        // PowerPoint (.pptx)
        if (lower.endsWith('.pptx')) {
            if (!window.JSZip) throw new Error('ספריית קריאת PowerPoint לא נטענה. רענני את הדף.');
            const zip = await JSZip.loadAsync(await file.arrayBuffer());
            const slideFiles = Object.keys(zip.files)
                .filter(p => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
                .sort((a, b) => {
                    const na = parseInt(a.match(/slide(\d+)\.xml/i)[1], 10);
                    const nb = parseInt(b.match(/slide(\d+)\.xml/i)[1], 10);
                    return na - nb;
                });
            const slidesText = [];
            for (const path of slideFiles) {
                const num = path.match(/slide(\d+)\.xml/i)[1];
                const xml = await zip.files[path].async('string');
                const txt = extractXmlText(xml);
                if (txt) slidesText.push(`[שקופית ${num}]\n${txt}`);
            }
            const combined = slidesText.join('\n\n');
            return {
                kind: 'pptx',
                extractedText: combined,
                inlineData: null,
                metaInfo: `PowerPoint • ${slideFiles.length} שקופיות`
            };
        }

        // Word (.docx)
        if (lower.endsWith('.docx')) {
            if (!window.JSZip) throw new Error('ספריית קריאת Word לא נטענה. רענני את הדף.');
            const zip = await JSZip.loadAsync(await file.arrayBuffer());
            const docFile = zip.files['word/document.xml'];
            if (!docFile) throw new Error(`לא ניתן לקרוא את תוכן הקובץ "${file.name}".`);
            const xml = await docFile.async('string');
            const text = extractXmlText(xml);
            return {
                kind: 'docx',
                extractedText: text,
                inlineData: null,
                metaInfo: `Word • ${text.length.toLocaleString()} תווים`
            };
        }

        if (lower.endsWith('.ppt') || lower.endsWith('.doc')) {
            throw new Error(`הפורמט הישן (${lower.slice(-4)}) אינו נתמך בדפדפן. שמרי כ-${lower.endsWith('.ppt') ? '.pptx' : '.docx'} או כ-PDF.`);
        }

        // PDF or Image -> multimodal base64 for Gemini
        const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
        const isImg = file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lower);
        if (!isPdf && !isImg) {
            throw new Error(`פורמט הקובץ "${file.name}" אינו נתמך. נתמכים: PDF, PowerPoint (.pptx), Word (.docx), תמונות וטקסט.`);
        }

        const mimeType = isPdf ? 'application/pdf' : (file.type || 'image/png');
        const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result).split(',')[1]);
            reader.onerror = () => reject(new Error('שגיאה בקריאת הקובץ'));
            reader.readAsDataURL(file);
        });

        return {
            kind: isPdf ? 'pdf' : 'image',
            extractedText: '',
            inlineData: { mimeType, data: base64 },
            metaInfo: `${isPdf ? 'PDF' : 'תמונה'} • ${formatFileSize(file.size)}`
        };
    }

    // ------------------------------------------------------------------------
    // 3. AI QUESTION GENERATOR & SECURE ENDPOINT SUPPORT
    // ------------------------------------------------------------------------
    function getProxyEndpoint() {
        if (window.STUDIFLOW_AI_PROXY) return window.STUDIFLOW_AI_PROXY;
        return srState.proxyUrl || '';
    }

    async function callStudyRunAI(promptText, multimodalParts) {
        const proxy = getProxyEndpoint().trim();
        if (proxy) {
            const res = await fetch(proxy, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ parts: [{ text: promptText }, ...multimodalParts] }],
                    generationConfig: { responseMimeType: 'application/json', temperature: 0.7 }
                })
            });
            if (!res.ok) throw new Error(`שגיאה משרת ה-AI (${res.status})`);
            const data = await res.json();
            if (data.questions || typeof data.sufficient === 'boolean') return data;
            const rawText = data?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
            return JSON.parse(rawText);
        }

        const key = (typeof sfKey !== 'undefined' && sfKey) ? sfKey.trim() : (srState.apiKey || '').trim();
        if (!key) {
            throw new Error('NO_AI_CONFIG');
        }

        const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: promptText }, ...multimodalParts] }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    temperature: 0.75
                }
            })
        });

        if (!res.ok) {
            throw new Error(`שגיאה בחיבור לשירות ה-AI (קוד ${res.status}). בדקי שהמפתח או השרת תקינים.`);
        }

        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (!text) throw new Error('לא התקבלה תשובה מהמערכת.');

        // Strip markdown fences if any
        const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
        return JSON.parse(cleaned);
    }

    async function generateQuestionsFromMaterials() {
        const selected = srState.materials.filter(m => m.checked);
        if (selected.length === 0) {
            srState.statusMessage = { type: 'error', text: 'יש לבחור לפחות קובץ אחד או להדביק טקסט לימודי כדי ליצור שאלות.' };
            renderStudyRunDOM();
            return;
        }

        // Verify there is meaningful content in text materials
        const hasBinary = selected.some(m => m.inlineData);
        const totalTextChars = selected.reduce((sum, m) => sum + (m.extractedText ? m.extractedText.trim().length : 0), 0);
        if (!hasBinary && totalTextChars < 40) {
            srState.statusMessage = { type: 'error', text: 'אין מספיק תוכן בחומרי הלימוד שנבחרו כדי ליצור שאלות אמינות. הוסיפי טקסט או קובץ מפורט יותר.' };
            renderStudyRunDOM();
            return;
        }

        srState.isGenerating = true;
        srState.statusMessage = null;
        srState.questionsReady = false;
        renderStudyRunDOM();

        try {
            const parts = [];
            let textBundle = '';
            for (const m of selected) {
                if (m.extractedText && m.extractedText.trim()) {
                    const snippet = m.extractedText.slice(0, 28000);
                    textBundle += `\n\n=== קובץ: ${m.name} ===\n${snippet}`;
                }
                if (m.inlineData) {
                    parts.push({ text: `קובץ מצורף לניתוח: ${m.name}` });
                    parts.push({ inlineData: m.inlineData });
                }
            }
            if (textBundle) {
                parts.unshift({ text: `תוכן טקסטואלי מחומרי הלימוד:\n${textBundle}` });
            }

            const diffLabel = srState.settings.difficulty;
            const count = srState.settings.questionCount;
            const variationSeed = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;

            const prompt = `
אתה מרצה אקדמי ומומחה בבניית מבחנים ומשחקי למידה ב-StudiFlow.
נתח אך ורק את חומרי הלימוד המצורפים (קבצים וטקסט) וצור ${count} שאלות תרגול איכותיות ברמת קושי "${diffLabel}".

כללים מחייבים:
1. בסס כל שאלה ותשובה אך ורק על המידע המופיע בחומרי הלימוד המצורפים. אל תמציא עובדות, נתונים או מושגים שאינם מופיעים בחומר!
2. אם אין מספיק תוכן בחומר כדי ליצור שאלות אמינות (לפחות 3 שאלות מבוססות), החזר {"sufficient": false, "reason": "הסבר קצר מדוע החומר אינו מספיק", "questions": []}.
3. כלול מגוון מתאים לחומר: שאלות הבנה, שאלות תיאורטיות, נוסחאות מתמטיות ושאלות חישוביות (אם קיימות בחומר).
4. שמור על שפת חומר הלימוד (אם החומר בעברית - כתוב בעברית; אם באנגלית/ערבית/שפה אחרת - כתוב בהתאם לשפת החומר או בעברית ברורה עם המונחים המקוריים).
5. לכל שאלה:
   - "question": ניסוח ברור וקריא (מתאים להצגה על מסך משחק).
   - "options": מערך של בדיוק 3 תשובות אפשריות קצרות וברורות.
   - "correctIndex": מספר 0, 1 או 2 (אינדקס התשובה הנכונה במערך options; השתיים האחרות חייבות להיות מסיחים הגיוניים ולא מגוחכים).
   - "explanation": הסבר ברור ומלמד מדוע התשובה נכונה.
   - "sourceRef": הפניה מדויקת לקובץ ולעמוד או לשקופית (לדוגמה: "הרצאה 3.pptx • שקופית 7" או "סיכום.pdf • עמוד 2") אם ניתן לזהות זאת מהחומר, אחרת שם הקובץ.
6. מזהה גיוון ליצירת שאלות חדשות ורעננות: ${variationSeed}.

החזר אובייקט JSON חוקי במבנה הבא בלבד:
{
  "sufficient": true,
  "reason": "",
  "questions": [
    {
      "question": "...",
      "options": ["...", "...", "..."],
      "correctIndex": 0,
      "explanation": "...",
      "sourceRef": "..."
    }
  ]
}`.trim();

            const result = await callStudyRunAI(prompt, parts);

            if (!result || result.sufficient === false || !Array.isArray(result.questions) || result.questions.length === 0) {
                const msg = result?.reason || 'לא נמצא מספיק מידע בחומרי הלימוד שנבחרו כדי ליצור שאלות ללא המצאת מידע.';
                srState.statusMessage = { type: 'error', text: msg };
                srState.isGenerating = false;
                renderStudyRunDOM();
                return;
            }

            const sanitized = result.questions
                .filter(q => q && q.question && Array.isArray(q.options) && q.options.length === 3 && [0, 1, 2].includes(Number(q.correctIndex)))
                .slice(0, count)
                .map(q => ({
                    question: String(q.question).trim(),
                    options: q.options.map(o => String(o).trim()),
                    correctIndex: Number(q.correctIndex),
                    explanation: String(q.explanation || 'זוהי התשובה המופיעה בחומר הלימוד.').trim(),
                    sourceRef: String(q.sourceRef || selected.map(s => s.name).join(', ')).trim()
                }));

            if (sanitized.length === 0) {
                srState.statusMessage = { type: 'error', text: 'לא התקבלו שאלות תקינות מניתוח הקבצים. נסי שוב או בדקי את החומר.' };
                srState.isGenerating = false;
                renderStudyRunDOM();
                return;
            }

            srState.generatedQuestions = sanitized;
            srState.isDemoMode = false;
            srState.questionsReady = true;
            srState.isGenerating = false;
            srState.statusMessage = {
                type: 'success',
                text: `נוצרו ${sanitized.length} שאלות מתוך ${selected.length} חומרי לימוד! לחצי על "התחלת משחק" כדי לרוץ 🚀`
            };
            if (typeof openToast === 'function') openToast(`נוצרו ${sanitized.length} שאלות בהצלחה!`);
        } catch (err) {
            srState.isGenerating = false;
            if (err && err.message === 'NO_AI_CONFIG') {
                srState.showAIConfig = true;
                srState.statusMessage = {
                    type: 'error',
                    text: 'כדי לנתח קבצים עם AI יש לחבר שרת AI מאובטח או להזין מפתח Gemini בחלונית "חיבור AI" מימין — או להפעיל "מצב הדגמה" לבדיקת המשחק.'
                };
            } else {
                srState.statusMessage = { type: 'error', text: err.message || 'אירעה שגיאה בניתוח החומר.' };
            }
        }
        renderStudyRunDOM();
    }

    // ------------------------------------------------------------------------
    // 4. DEMO QUESTIONS (Only used when user explicitly picks Demo Mode)
    // ------------------------------------------------------------------------
    const DEMO_QUESTION_BANK = [
        {
            question: 'אם פונקציית הביקוש היא P = 100 - 2Q והמחיר בשוק הוא P = 40, מהי הכמות המבוקשת Q?',
            options: ['Q = 30', 'Q = 20', 'Q = 60'],
            correctIndex: 0,
            explanation: 'נציב P = 40 במשוואה: 40 = 100 - 2Q ← 2Q = 60 ← Q = 30.',
            sourceRef: 'מצב הדגמה • כלכלה ומתמטיקה'
        },
        {
            question: 'מהי הסיבוכיות בזמן ממוצע של חיפוש בינארי (Binary Search) במערך ממוין בגודל n?',
            options: ['O(log n)', 'O(n)', 'O(n²)'],
            correctIndex: 0,
            explanation: 'בכל צעד החיפוש הבינארי חוצה את טווח החיפוש לשניים, ולכן מספר הצעדים המרבי הוא log₂(n).',
            sourceRef: 'מצב הדגמה • מדעי המחשב'
        },
        {
            question: 'מה קורה לסטיית התקן של מדגם אם מכפילים את כל הערכים בסדרה פי 3?',
            options: ['סטיית התקן גדלה פי 3', 'סטיית התקן נשארת זהה', 'סטיית התקן גדלה פי 9'],
            correctIndex: 0,
            explanation: 'השונות גדלה פי 3² = 9, ולכן השורש שלה — סטיית התקן — גדל פי 3.',
            sourceRef: 'מצב הדגמה • סטטיסטיקה'
        },
        {
            question: 'באיזה אברון בתא מתבצע רוב ייצור מולקולות ה-ATP בנשימה התאית האירובית?',
            options: ['מיטוכונדריה', 'ריבוזום', 'מערכת גולג׳י'],
            correctIndex: 0,
            explanation: 'המיטוכונדריה מכונה "תחנת הכוח של התא" ובה מתבצעים מעגל קרבס והזרחון החמצני ליצירת ATP.',
            sourceRef: 'מצב הדגמה • ביולוגיה'
        },
        {
            question: 'מהי הנגזרת של הפונקציה f(x) = 3x² + 5x - 7?',
            options: ["f'(x) = 6x + 5", "f'(x) = 3x + 5", "f'(x) = 6x² + 5"],
            correctIndex: 0,
            explanation: 'לפי כלל החזקה: נגזרת של 3x² היא 6x, נגזרת של 5x היא 5, ונגזרת של קבוע (-7) היא 0.',
            sourceRef: 'מצב הדגמה • חדו״א'
        },
        {
            question: 'ברשתות תקשורת, איזה פרוטוקול אחראי על העברה אמינה ומסודרת של חבילות מידע (Packets)?',
            options: ['TCP', 'UDP', 'ARP'],
            correctIndex: 0,
            explanation: 'פרוטוקול TCP מבצע לחיצת יד משולשת, מספור חבילות ושליחה חוזרת בעת אובדן, בניגוד ל-UDP.',
            sourceRef: 'מצב הדגמה • תקשורת מחשבים'
        },
        {
            question: 'אם ההכנסה החודשית היא 5,000 ₪ וההוצאות הקבועות הן 3,250 ₪, מהו אחוז ההכנסה שנשאר לחיסכון והוצאות משתנות?',
            options: ['35%', '25%', '65%'],
            correctIndex: 0,
            explanation: 'היתרה היא 5,000 - 3,250 = 1,750 ₪. החלק היחסי הוא 1,750 / 5,000 = 0.35 = 35%.',
            sourceRef: 'מצב הדגמה • ניהול פיננסי'
        },
        {
            question: 'בפסיכולוגיה קוגניטיבית, מהו הטווח הממוצע של זיכרון העבודה (חוק מילר)?',
            options: ['7 ± 2 פריטים', '20 ± 4 פריטים', '2 פריטים בלבד'],
            correctIndex: 0,
            explanation: 'ג׳ורג׳ מילר תיאר שקיבולת זיכרון העבודה המיידי היא כ-7 פלוס מינוס 2 יחידות מידע (Chunks).',
            sourceRef: 'מצב הדגמה • פסיכולוגיה'
        },
        {
            question: 'מהו הערך של log₂(64)?',
            options: ['6', '8', '5'],
            correctIndex: 0,
            explanation: 'מפני ש-2⁶ = 64, הלוגריתם בבסיס 2 של 64 שווה ל-6.',
            sourceRef: 'מצב הדגמה • מתמטיקה בדידה'
        },
        {
            question: 'בשיטת למידה מרווחת (Spaced Repetition), מדוע מומלץ לחזור על החומר במרווחי זמן גדלים?',
            options: ['כדי לחזק את השליפה מהזיכרון לטווח ארוך לפני השכחה', 'כדי לקצר את שעות השינה', 'כדי לקרוא רק את הכותרות'],
            correctIndex: 0,
            explanation: 'חזרה בדיוק לפני דעיכת הזיכרון מאטה את עקומת השכחה ומעמיקה את הקידוד לטווח ארוך.',
            sourceRef: 'מצב הדגמה • אסטרטגיות למידה'
        },
        {
            question: 'אם קובייה הוגנת בעלת 6 פאות מוטלת פעם אחת, מהי ההסתברות לקבל מספר זוגי הגדול מ-2?',
            options: ['1/3', '1/2', '2/3'],
            correctIndex: 0,
            explanation: 'התוצאות הזוגיות הגדולות מ-2 הן {4, 6} — כלומר 2 מתוך 6 אפשרויות, שהם 2/6 = 1/3.',
            sourceRef: 'מצב הדגמה • הסתברות'
        },
        {
            question: 'איזו תכונה ב-CSS Grid מחלקת מיכל ל-3 עמודות שוות?',
            options: ['grid-template-columns: repeat(3, 1fr)', 'flex-direction: column', 'display: inline-block'],
            correctIndex: 0,
            explanation: 'הפונקציה repeat(3, 1fr) ב-CSS Grid יוצרת 3 עמודות ברוחב יחסי שווה.',
            sourceRef: 'מצב הדגמה • פיתוח ווב'
        }
    ];

    function buildDemoQuestions(targetCount) {
        const out = [];
        for (let i = 0; i < targetCount; i++) {
            const base = DEMO_QUESTION_BANK[i % DEMO_QUESTION_BANK.length];
            out.push({
                question: base.question,
                options: [...base.options],
                correctIndex: base.correctIndex,
                explanation: base.explanation,
                sourceRef: base.sourceRef
            });
        }
        return out;
    }

    // ------------------------------------------------------------------------
    // 5. WEB AUDIO SOUND & MUSIC ENGINE
    // ------------------------------------------------------------------------
    const StudyRunAudio = {
        ctx: null,
        muted: false,
        musicTimer: null,
        stepIdx: 0,
        ensure() {
            if (this.muted || (typeof uiState !== 'undefined' && uiState.focusMode)) return null;
            if (!this.ctx) {
                const AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return null;
                this.ctx = new AC();
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume().catch(() => {});
            }
            return this.ctx;
        },
        tone(freq, duration = 0.14, type = 'sine', gainVal = 0.06, delay = 0) {
            const ctx = this.ensure();
            if (!ctx) return;
            try {
                const now = ctx.currentTime + delay;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = type;
                osc.frequency.setValueAtTime(freq, now);
                gain.gain.setValueAtTime(0.0001, now);
                gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + duration + 0.02);
            } catch (e) {}
        },
        playLaneSwitch() {
            this.tone(420, 0.07, 'triangle', 0.035);
        },
        playJump() {
            const ctx = this.ensure();
            if (!ctx) return;
            try {
                const now = ctx.currentTime;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(280, now);
                osc.frequency.exponentialRampToValueAtTime(560, now + 0.16);
                gain.gain.setValueAtTime(0.05, now);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 0.2);
            } catch (e) {}
        },
        playFootstep() {
            this.tone(130, 0.04, 'triangle', 0.015);
        },
        playSuccess() {
            [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
                this.tone(f, 0.22, 'sine', 0.065, i * 0.07);
            });
        },
        playWrong() {
            this.tone(240, 0.18, 'sawtooth', 0.045, 0);
            this.tone(185, 0.25, 'sawtooth', 0.045, 0.14);
        },
        startMusic() {
            this.stopMusic();
            if (this.muted) return;
            const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0];
            this.musicTimer = setInterval(() => {
                if (this.muted || srState.phase !== 'playing' || srState.paused || srState.awaitingContinue) return;
                const note = scale[this.stepIdx % scale.length];
                this.tone(note, 0.34, 'sine', 0.022);
                if (this.stepIdx % 4 === 0) {
                    this.tone(note / 2, 0.45, 'triangle', 0.018);
                }
                this.stepIdx++;
            }, 420);
        },
        stopMusic() {
            if (this.musicTimer) {
                clearInterval(this.musicTimer);
                this.musicTimer = null;
            }
        },
        toggleMute() {
            this.muted = !this.muted;
            if (this.muted) this.stopMusic();
            else if (srState.phase === 'playing') this.startMusic();
            updateGameHud();
        }
    };

    // ------------------------------------------------------------------------
    // 6. THREE.JS 3D ENGINE (Subway-Surfers-style Runner)
    // ------------------------------------------------------------------------
    const LANE_X = [-3.4, 0, 3.4];

    function makeSignTexture(text, bgHex, borderHex, badgeText) {
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');

        // Background rounded rect
        ctx.fillStyle = bgHex;
        roundRect(ctx, 8, 8, 496, 240, 32);
        ctx.fill();

        ctx.lineWidth = 10;
        ctx.strokeStyle = borderHex;
        roundRect(ctx, 8, 8, 496, 240, 32);
        ctx.stroke();

        // Top badge
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        roundRect(ctx, 180, 22, 152, 36, 18);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 20px Heebo, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, 256, 41);

        // Wrapped answer text
        const words = String(text || '').split(/\s+/);
        const lines = [];
        let cur = '';
        ctx.font = 'bold 29px Heebo, Arial, sans-serif';
        for (const w of words) {
            const test = cur ? `${cur} ${w}` : w;
            if (ctx.measureText(test).width > 440 && cur) {
                lines.push(cur);
                cur = w;
            } else {
                cur = test;
            }
        }
        if (cur) lines.push(cur);
        const displayLines = lines.slice(0, 4);
        const lineHeight = 36;
        const startY = 144 - ((displayLines.length - 1) * lineHeight) / 2;

        ctx.fillStyle = '#FFFFFF';
        displayLines.forEach((line, i) => {
            ctx.fillText(line, 256, startY + i * lineHeight);
        });

        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return tex;
    }

    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    const StudyRun3D = {
        renderer: null,
        scene: null,
        camera: null,
        player: null,
        limbs: {},
        lane: 1, // 0=Left, 1=Center, 2=Right
        targetX: 0,
        jumpVel: 0,
        jumpY: 0,
        runTime: 0,
        footstepAccum: 0,
        rafId: null,
        lastTs: 0,
        props: [],
        butterflies: [],
        clouds: [],
        laneLines: [],
        gateGroup: null,
        gateMeshes: [],
        gateZ: -46,
        gateDashing: false,
        gateDashCallback: null,
        particles: [],
        cameraShake: 0,
        resizeHandler: null,

        init(container) {
            this.destroy();
            if (!window.THREE || !container) return false;

            const isGalaxy = (typeof uiState !== 'undefined' && uiState.colorTheme === 'galaxy');
            const width = Math.max(container.clientWidth || 640, 320);
            const height = Math.max(container.clientHeight || 460, 340);

            this.scene = new THREE.Scene();
            this.scene.background = new THREE.Color(isGalaxy ? 0x070B1E : 0xD6EEFF);
            this.scene.fog = new THREE.Fog(isGalaxy ? 0x070B1E : 0xDCEFFF, 32, 115);

            this.camera = new THREE.PerspectiveCamera(56, width / height, 0.1, 200);
            this.camera.position.set(0, 4.9, 8.8);
            this.camera.lookAt(0, 1.8, -16);

            this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
            this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            this.renderer.setSize(width, height);
            this.renderer.shadowMap.enabled = true;
            container.innerHTML = '';
            container.appendChild(this.renderer.domElement);
            this.renderer.domElement.style.display = 'block';
            this.renderer.domElement.style.width = '100%';
            this.renderer.domElement.style.height = '100%';

            // Lights
            const hemi = new THREE.HemisphereLight(
                isGalaxy ? 0xC4B5FD : 0xFFFFFF,
                isGalaxy ? 0x1E1B4B : 0xA7F3D0,
                isGalaxy ? 0.95 : 1.05
            );
            this.scene.add(hemi);

            const dir = new THREE.DirectionalLight(isGalaxy ? 0xE0E7FF : 0xFFF7E6, 0.9);
            dir.position.set(12, 22, 14);
            dir.castShadow = true;
            this.scene.add(dir);

            this.buildTrack(isGalaxy);
            this.buildSkyAndProps(isGalaxy);
            this.buildCharacter(isGalaxy);
            this.buildGates();

            this.lane = 1;
            this.targetX = LANE_X[1];
            this.jumpY = 0;
            this.jumpVel = 0;
            this.gateDashing = false;
            this.gateDashCallback = null;
            this.particles = [];
            this.cameraShake = 0;

            this.resizeHandler = () => {
                if (!this.renderer || !this.camera || !container) return;
                const w = Math.max(container.clientWidth || 640, 320);
                const h = Math.max(container.clientHeight || 460, 340);
                this.camera.aspect = w / h;
                this.camera.updateProjectionMatrix();
                this.renderer.setSize(w, h);
            };
            window.addEventListener('resize', this.resizeHandler);

            this.lastTs = performance.now();
            const tick = (ts) => {
                this.rafId = requestAnimationFrame(tick);
                const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
                this.lastTs = ts;
                this.update(dt);
                this.renderer.render(this.scene, this.camera);
            };
            this.rafId = requestAnimationFrame(tick);
            return true;
        },

        buildTrack(isGalaxy) {
            // Ground lawn / space floor
            const floorGeo = new THREE.PlaneGeometry(140, 220);
            const floorMat = new THREE.MeshLambertMaterial({ color: isGalaxy ? 0x0B112B : 0xBCEAD5 });
            const floor = new THREE.Mesh(floorGeo, floorMat);
            floor.rotation.x = -Math.PI / 2;
            floor.position.set(0, -0.02, -55);
            floor.receiveShadow = true;
            this.scene.add(floor);

            // 3-lane main track
            const trackGeo = new THREE.BoxGeometry(11.4, 0.16, 160);
            const trackMat = new THREE.MeshLambertMaterial({ color: isGalaxy ? 0x1E1B4B : 0xF3E8FF });
            const track = new THREE.Mesh(trackGeo, trackMat);
            track.position.set(0, -0.06, -55);
            track.receiveShadow = true;
            this.scene.add(track);

            // Pastel / Neon side curbs
            [-5.85, 5.85].forEach((x, idx) => {
                const curbGeo = new THREE.BoxGeometry(0.45, 0.3, 160);
                const curbMat = new THREE.MeshLambertMaterial({
                    color: isGalaxy ? (idx === 0 ? 0x818CF8 : 0x38BDF8) : (idx === 0 ? 0xF472B6 : 0x38BDF8)
                });
                const curb = new THREE.Mesh(curbGeo, curbMat);
                curb.position.set(x, 0.08, -55);
                this.scene.add(curb);
            });

            // Scrolling lane dashes
            this.laneLines = [];
            const dashGeo = new THREE.BoxGeometry(0.18, 0.04, 2.4);
            const dashMat = new THREE.MeshBasicMaterial({ color: isGalaxy ? 0xA5B4FC : 0xFFFFFF });
            for (let z = 12; z > -115; z -= 6.5) {
                [-1.7, 1.7].forEach(lx => {
                    const dash = new THREE.Mesh(dashGeo, dashMat);
                    dash.position.set(lx, 0.04, z);
                    this.scene.add(dash);
                    this.laneLines.push(dash);
                });
            }
        },

        createTree(isGalaxy) {
            const g = new THREE.Group();
            const trunk = new THREE.Mesh(
                new THREE.CylinderGeometry(0.24, 0.34, 1.9, 8),
                new THREE.MeshLambertMaterial({ color: isGalaxy ? 0x4C1D95 : 0xB47B56 })
            );
            trunk.position.y = 0.95;
            g.add(trunk);

            const canopyColor = isGalaxy
                ? [0x6366F1, 0x8B5CF6, 0x0EA5E9][Math.floor(Math.random() * 3)]
                : [0x86EFAC, 0xF9A8D4, 0xC4B5FD, 0xFDE68A][Math.floor(Math.random() * 4)];
            const crown = new THREE.Mesh(
                new THREE.SphereGeometry(1.15, 12, 10),
                new THREE.MeshLambertMaterial({ color: canopyColor })
            );
            crown.position.y = 2.45;
            g.add(crown);

            const crown2 = new THREE.Mesh(
                new THREE.SphereGeometry(0.75, 10, 8),
                new THREE.MeshLambertMaterial({ color: canopyColor })
            );
            crown2.position.set(0.55, 2.05, 0.25);
            g.add(crown2);
            return g;
        },

        createGiantBook() {
            const g = new THREE.Group();
            const colors = [0xF472B6, 0x818CF8, 0x34D399, 0xFBBF24, 0x60A5FA];
            for (let i = 0; i < 2; i++) {
                const c = colors[Math.floor(Math.random() * colors.length)];
                const cover = new THREE.Mesh(
                    new THREE.BoxGeometry(2.1 - i * 0.2, 0.48, 1.5 - i * 0.15),
                    new THREE.MeshLambertMaterial({ color: c })
                );
                cover.position.y = 0.24 + i * 0.52;
                cover.rotation.y = i * 0.25;
                g.add(cover);

                const pages = new THREE.Mesh(
                    new THREE.BoxGeometry(1.92 - i * 0.2, 0.34, 1.38 - i * 0.15),
                    new THREE.MeshLambertMaterial({ color: 0xFFFDF7 })
                );
                pages.position.set(0.06, 0.24 + i * 0.52, 0);
                pages.rotation.y = i * 0.25;
                g.add(pages);
            }
            return g;
        },

        createPencilAndPot() {
            const g = new THREE.Group();
            // Flowerpot
            const pot = new THREE.Mesh(
                new THREE.CylinderGeometry(0.48, 0.34, 0.65, 10),
                new THREE.MeshLambertMaterial({ color: 0xFB923C })
            );
            pot.position.set(0, 0.32, 0);
            g.add(pot);

            // Flower inside pot
            const stem = new THREE.Mesh(
                new THREE.CylinderGeometry(0.05, 0.05, 0.75, 6),
                new THREE.MeshLambertMaterial({ color: 0x22C55E })
            );
            stem.position.set(0, 0.85, 0);
            g.add(stem);

            const blossomColor = [0xEC4899, 0xA855F7, 0xFACC15, 0x38BDF8][Math.floor(Math.random() * 4)];
            const blossom = new THREE.Mesh(
                new THREE.DodecahedronGeometry(0.28, 0),
                new THREE.MeshLambertMaterial({ color: blossomColor })
            );
            blossom.position.set(0, 1.28, 0);
            g.add(blossom);

            // Giant pencil leaning beside pot
            const pencilGroup = new THREE.Group();
            const body = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.14, 1.9, 6),
                new THREE.MeshLambertMaterial({ color: 0xFACC15 })
            );
            body.position.y = 0.95;
            pencilGroup.add(body);
            const tip = new THREE.Mesh(
                new THREE.ConeGeometry(0.14, 0.42, 6),
                new THREE.MeshLambertMaterial({ color: 0xFDE68A })
            );
            tip.position.y = 2.1;
            pencilGroup.add(tip);
            const eraser = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.14, 0.24, 8),
                new THREE.MeshLambertMaterial({ color: 0xF472B6 })
            );
            eraser.position.y = -0.08;
            pencilGroup.add(eraser);

            pencilGroup.position.set(0.75, 0.15, 0.2);
            pencilGroup.rotation.z = 0.26;
            g.add(pencilGroup);

            return g;
        },

        createButterfly() {
            const g = new THREE.Group();
            const col = [0xF472B6, 0xFBBF24, 0x38BDF8, 0xC084FC][Math.floor(Math.random() * 4)];
            const wingMat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
            const wingGeo = new THREE.PlaneGeometry(0.36, 0.26);

            const leftWing = new THREE.Mesh(wingGeo, wingMat);
            leftWing.position.x = -0.18;
            leftWing.rotation.x = Math.PI / 2;

            const rightWing = new THREE.Mesh(wingGeo, wingMat);
            rightWing.position.x = 0.18;
            rightWing.rotation.x = Math.PI / 2;

            g.add(leftWing, rightWing);
            g.userData = { leftWing, rightWing, phase: Math.random() * Math.PI * 2, baseY: 2.0 + Math.random() * 1.8 };
            return g;
        },

        buildSkyAndProps(isGalaxy) {
            this.props = [];
            this.butterflies = [];
            this.clouds = [];

            // Clouds or Cosmic Planets overhead
            for (let i = 0; i < 8; i++) {
                if (isGalaxy) {
                    const planet = new THREE.Mesh(
                        new THREE.SphereGeometry(1.1 + (i % 3) * 0.55, 16, 12),
                        new THREE.MeshBasicMaterial({ color: [0xFBBF24, 0x818CF8, 0x38BDF8, 0xF472B6][i % 4] })
                    );
                    planet.position.set((i % 2 === 0 ? -1 : 1) * (14 + (i % 4) * 5), 11 + (i % 3) * 3, -20 - i * 13);
                    this.scene.add(planet);
                    this.clouds.push(planet);
                } else {
                    const cg = new THREE.Group();
                    const mat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
                    [0, -0.9, 0.9].forEach((ox, k) => {
                        const puff = new THREE.Mesh(new THREE.SphereGeometry(k === 0 ? 1.1 : 0.8, 10, 8), mat);
                        puff.position.set(ox, k === 0 ? 0.2 : 0, 0);
                        cg.add(puff);
                    });
                    cg.position.set((i % 2 === 0 ? -1 : 1) * (10 + (i % 3) * 6), 11 + (i % 3) * 2.2, -15 - i * 14);
                    this.scene.add(cg);
                    this.clouds.push(cg);
                }
            }

            // Starfield in Galaxy mode
            if (isGalaxy) {
                const starGeo = new THREE.BufferGeometry();
                const verts = [];
                for (let i = 0; i < 360; i++) {
                    verts.push((Math.random() - 0.5) * 120, 4 + Math.random() * 40, -Math.random() * 120);
                }
                starGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
                const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xFFFFFF, size: 0.35 }));
                this.scene.add(stars);
            }

            // Side scenery props along track
            for (let z = 6; z > -106; z -= 9) {
                [-1, 1].forEach(side => {
                    const roll = Math.random();
                    let prop;
                    if (roll < 0.42) prop = this.createTree(isGalaxy);
                    else if (roll < 0.72) prop = this.createGiantBook();
                    else prop = this.createPencilAndPot();

                    prop.position.set(side * (7.6 + Math.random() * 3.8), 0, z - Math.random() * 3);
                    this.scene.add(prop);
                    this.props.push(prop);
                });
            }

            // Butterflies
            for (let i = 0; i < 7; i++) {
                const b = this.createButterfly();
                b.position.set((Math.random() - 0.5) * 14, b.userData.baseY, -10 - i * 12);
                this.scene.add(b);
                this.butterflies.push(b);
            }
        },

        buildCharacter(isGalaxy) {
            const g = new THREE.Group();
            const skinMat = new THREE.MeshLambertMaterial({ color: 0xFCD5B5 });
            const hoodieMat = new THREE.MeshLambertMaterial({ color: isGalaxy ? 0x6366F1 : 0xEC4899 });
            const pantsMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
            const bagMat = new THREE.MeshLambertMaterial({ color: isGalaxy ? 0xF59E0B : 0x14B8A6 });
            const hairMat = new THREE.MeshLambertMaterial({ color: 0x3B2314 });
            const shoeMat = new THREE.MeshLambertMaterial({ color: 0xFFFFFF });

            // Torso
            const torso = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.0, 0.52), hoodieMat);
            torso.position.y = 1.45;
            torso.castShadow = true;
            g.add(torso);

            // Backpack (תיק לימודים) on back (+Z faces camera!)
            const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.82, 0.34), bagMat);
            backpack.position.set(0, 1.48, 0.38);
            g.add(backpack);
            const bagFlap = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.36), new THREE.MeshLambertMaterial({ color: 0xFDE68A }));
            bagFlap.position.set(0, 1.78, 0.38);
            g.add(bagFlap);

            // Head
            const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), skinMat);
            head.position.y = 2.28;
            g.add(head);

            const cap = new THREE.Mesh(
                new THREE.SphereGeometry(0.38, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
                hairMat
            );
            cap.position.y = 2.32;
            g.add(cap);

            // Limbs with pivot groups
            const makeLimb = (w, h, d, mat, px, py) => {
                const pivot = new THREE.Group();
                pivot.position.set(px, py, 0);
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
                mesh.position.y = -h / 2;
                pivot.add(mesh);
                g.add(pivot);
                return pivot;
            };

            const leftArm = makeLimb(0.24, 0.78, 0.24, hoodieMat, -0.56, 1.85);
            const rightArm = makeLimb(0.24, 0.78, 0.24, hoodieMat, 0.56, 1.85);
            const leftLeg = makeLimb(0.28, 0.82, 0.28, pantsMat, -0.22, 0.96);
            const rightLeg = makeLimb(0.28, 0.82, 0.28, pantsMat, 0.22, 0.96);

            const lShoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.42), shoeMat);
            lShoe.position.set(0, -0.86, -0.06);
            leftLeg.add(lShoe);
            const rShoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.42), shoeMat);
            rShoe.position.set(0, -0.86, -0.06);
            rightLeg.add(rShoe);

            this.limbs = { leftArm, rightArm, leftLeg, rightLeg, torso };
            this.player = g;
            this.scene.add(g);
        },

        buildGates() {
            if (this.gateGroup) this.scene.remove(this.gateGroup);
            this.gateGroup = new THREE.Group();
            this.gateMeshes = [];

            for (let i = 0; i < 3; i++) {
                const laneGate = new THREE.Group();
                laneGate.position.set(LANE_X[i], 0, 0);

                const pillarMat = new THREE.MeshLambertMaterial({ color: 0x818CF8, emissive: 0x1E1B4B });
                const leftP = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 10), pillarMat);
                leftP.position.set(-1.35, 1.8, 0);
                const rightP = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 10), pillarMat);
                rightP.position.set(1.35, 1.8, 0);

                const archBar = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.35, 0.35), pillarMat);
                archBar.position.set(0, 3.65, 0);

                // Glowing semi-transparent portal curtain
                const portalMat = new THREE.MeshBasicMaterial({
                    color: 0xA5B4FC,
                    transparent: true,
                    opacity: 0.22,
                    side: THREE.DoubleSide
                });
                const portal = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 3.35), portalMat);
                portal.position.set(0, 1.75, 0);

                // Crisp answer board above gate
                const signMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
                const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 1.6), signMat);
                sign.position.set(0, 4.65, 0.06);

                laneGate.add(leftP, rightP, archBar, portal, sign);
                this.gateGroup.add(laneGate);
                this.gateMeshes.push({ group: laneGate, pillarMat, portalMat, signMat });
            }

            this.gateGroup.position.z = -46;
            this.scene.add(this.gateGroup);
        },

        setQuestionGates(options) {
            if (!this.gateMeshes.length) return;
            const badges = ['נתיב שמאל', 'נתיב אמצע', 'נתיב ימין'];
            const bgColors = ['#4F46E5', '#7C3AED', '#0D9488'];

            this.gateMeshes.forEach((gm, i) => {
                gm.pillarMat.color.setHex(0x818CF8);
                gm.pillarMat.emissive.setHex(0x1E1B4B);
                gm.portalMat.color.setHex(0xA5B4FC);
                gm.portalMat.opacity = 0.22;

                const tex = makeSignTexture(options[i] || '', bgColors[i], '#E0E7FF', badges[i]);
                if (gm.signMat.map) gm.signMat.map.dispose();
                gm.signMat.map = tex;
                gm.signMat.needsUpdate = true;
            });

            this.gateZ = -48;
            this.gateGroup.position.z = this.gateZ;
            this.gateDashing = false;
            this.gateDashCallback = null;
        },

        flashGateResult(laneIdx, isCorrect) {
            const gm = this.gateMeshes[laneIdx];
            if (!gm) return;
            const color = isCorrect ? 0x10B981 : 0xEF4444;
            gm.pillarMat.color.setHex(color);
            gm.pillarMat.emissive.setHex(color);
            gm.portalMat.color.setHex(color);
            gm.portalMat.opacity = 0.55;

            if (isCorrect) {
                this.spawnBurst(LANE_X[laneIdx], 2.1, 0);
            } else {
                this.cameraShake = 0.35;
            }
        },

        spawnBurst(x, y, z) {
            if (!this.scene) return;
            const palette = [0xF472B6, 0xFBBF24, 0x34D399, 0x60A5FA, 0xC084FC];
            for (let i = 0; i < 24; i++) {
                const p = new THREE.Mesh(
                    new THREE.OctahedronGeometry(0.16, 0),
                    new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
                );
                p.position.set(x, y, z);
                p.userData = {
                    vx: (Math.random() - 0.5) * 9,
                    vy: 2 + Math.random() * 6,
                    vz: (Math.random() - 0.5) * 6,
                    life: 1.0
                };
                this.scene.add(p);
                this.particles.push(p);
            }
        },

        moveLane(delta) {
            if (srState.phase !== 'playing' || srState.paused || srState.awaitingContinue || this.gateDashing) return;
            const next = Math.max(0, Math.min(2, this.lane + delta));
            if (next !== this.lane) {
                this.lane = next;
                this.targetX = LANE_X[this.lane];
                StudyRunAudio.playLaneSwitch();
                updateGameHud();
            }
        },

        setLane(idx) {
            if (srState.phase !== 'playing' || srState.paused || srState.awaitingContinue || this.gateDashing) return;
            const clamped = Math.max(0, Math.min(2, idx));
            if (clamped !== this.lane) {
                this.lane = clamped;
                this.targetX = LANE_X[this.lane];
                StudyRunAudio.playLaneSwitch();
                updateGameHud();
            }
        },

        jump() {
            if (srState.phase !== 'playing' || srState.paused || srState.awaitingContinue) return;
            if (this.jumpY <= 0.02) {
                this.jumpVel = 9.4;
                StudyRunAudio.playJump();
            }
        },

        dashStartTs: 0,
        dashStartZ: -48,
        dashToGate(onArrive) {
            if (this.gateDashing) return;
            this.gateDashing = true;
            this.dashStartTs = performance.now();
            this.dashStartZ = this.gateZ;
            this.gateDashCallback = onArrive;
        },

        update(dt) {
            if (!this.player) return;

            const isPaused = srState.phase !== 'playing' || srState.paused || srState.awaitingContinue;

            if (!isPaused) {
                const trackSpeed = this.gateDashing ? 42 : 16;
                this.runTime += dt * (this.gateDashing ? 2.1 : 1.0);

                // Footsteps
                if (this.jumpY <= 0.05) {
                    this.footstepAccum += dt;
                    if (this.footstepAccum > 0.34) {
                        this.footstepAccum = 0;
                        StudyRunAudio.playFootstep();
                    }
                }

                // Scroll lane dashes & props
                this.laneLines.forEach(d => {
                    d.position.z += trackSpeed * dt;
                    if (d.position.z > 12) d.position.z -= 123.5;
                });

                this.props.forEach(p => {
                    p.position.z += trackSpeed * dt;
                    if (p.position.z > 12) p.position.z -= 115;
                });

                // Gate approach synchronized with question timer
                if (this.gateDashing) {
                    const p = Math.min(1, (performance.now() - this.dashStartTs) / 280);
                    this.gateZ = this.dashStartZ * (1 - p);
                    this.gateGroup.position.z = this.gateZ;
                    if (p >= 1) {
                        this.gateZ = 0;
                        this.gateGroup.position.z = 0;
                        this.gateDashing = false;
                        const cb = this.gateDashCallback;
                        this.gateDashCallback = null;
                        if (cb) cb(this.lane);
                    }
                } else {
                    // Gently glide from -48 toward -10 across the allotted question time
                    const ratio = Math.max(0, Math.min(1, 1 - (srState.timeLeft / (srState.settings.timePerQuestion || 60))));
                    this.gateZ = -48 + ratio * 38;
                    this.gateGroup.position.z = this.gateZ;
                }
            }

            // Butterflies always flutter gracefully
            this.butterflies.forEach(b => {
                b.userData.phase += dt * 11;
                const flap = Math.sin(b.userData.phase) * 0.75;
                b.userData.leftWing.rotation.y = flap;
                b.userData.rightWing.rotation.y = -flap;
                b.position.y = b.userData.baseY + Math.sin(b.userData.phase * 0.3) * 0.35;
                if (!isPaused) {
                    b.position.z += 12 * dt;
                    if (b.position.z > 12) b.position.z = -90;
                }
            });

            // Smooth lane X & tilt
            const dx = this.targetX - this.player.position.x;
            this.player.position.x += dx * Math.min(1, dt * 13);
            this.player.rotation.z = -dx * 0.08;

            // Jump physics
            if (this.jumpY > 0 || this.jumpVel > 0) {
                this.jumpY += this.jumpVel * dt;
                this.jumpVel -= 24 * dt;
                if (this.jumpY <= 0) {
                    this.jumpY = 0;
                    this.jumpVel = 0;
                }
            }

            // Running animation
            const swing = isPaused ? 0 : Math.sin(this.runTime * 11) * 0.75;
            const bob = isPaused ? 0 : Math.abs(Math.cos(this.runTime * 11)) * 0.12;
            this.player.position.y = this.jumpY + (this.jumpY > 0 ? 0 : bob);

            this.limbs.leftArm.rotation.x = swing;
            this.limbs.rightArm.rotation.x = -swing;
            this.limbs.leftLeg.rotation.x = -swing;
            this.limbs.rightLeg.rotation.x = swing;

            // Camera trail + subtle shake
            const camTargetX = this.player.position.x * 0.48;
            this.camera.position.x += (camTargetX - this.camera.position.x) * Math.min(1, dt * 6);
            if (this.cameraShake > 0) {
                this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
                this.camera.position.y = 4.9 + (Math.random() - 0.5) * this.cameraShake;
            } else {
                this.camera.position.y = 4.9;
            }

            // Update burst particles
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.userData.life -= dt * 1.1;
                p.position.x += p.userData.vx * dt;
                p.position.y += p.userData.vy * dt;
                p.position.z += p.userData.vz * dt;
                p.userData.vy -= 14 * dt;
                p.rotation.x += 6 * dt;
                p.rotation.y += 5 * dt;
                if (p.userData.life <= 0) {
                    this.scene.remove(p);
                    this.particles.splice(i, 1);
                }
            }
        },

        destroy() {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            if (this.resizeHandler) {
                window.removeEventListener('resize', this.resizeHandler);
                this.resizeHandler = null;
            }
            if (this.renderer) {
                this.renderer.dispose();
                this.renderer = null;
            }
            this.scene = null;
            this.camera = null;
            this.player = null;
            this.gateGroup = null;
            this.gateMeshes = [];
            this.props = [];
            this.butterflies = [];
            this.particles = [];
        }
    };

    // ------------------------------------------------------------------------
    // 7. GAME STATE & FLOW CONTROLLER
    // ------------------------------------------------------------------------
    const srState = {
        loadedForUserKey: null,
        materials: [],
        drawerOpen: false, // mobile collapsible drawer
        showManualText: false,
        showAIConfig: false,
        proxyUrl: '',
        apiKey: '',
        settings: {
            questionCount: 10,
            difficulty: 'בינונית',
            timePerQuestion: 60 // default 1 minute
        },
        isGenerating: false,
        questionsReady: false,
        isDemoMode: false,
        generatedQuestions: [],
        statusMessage: null,

        // Active game state
        phase: 'setup', // 'setup' | 'playing' | 'results'
        deck: [],
        currentIndex: 0,
        currentQuestion: null, // { question, shuffledOptions, correctLane, explanation, sourceRef }
        score: 0,
        hearts: 3,
        streak: 0,
        correctCount: 0,
        wrongCount: 0,
        flowersEarnedThisRun: 0,
        mistakes: [],
        timeLeft: 60,
        paused: false,
        awaitingContinue: false,
        feedbackData: null, // { isCorrect, chosenText, correctText, explanation, sourceRef, bonusMsg }
        exitConfirmOpen: false,
        timerInterval: null
    };

    const ENCOURAGEMENTS = [
        'כל הכבוד! ממשיכים קדימה 🌸',
        'תשובה מדויקת! איזה ריכוז! ✨',
        'מצוין! את שולטת בחומר! 🌟',
        'בום! צעד ענק להצלחה! 🚀'
    ];

    function shuffleQuestionForRun(rawQ) {
        const pairs = rawQ.options.map((opt, idx) => ({
            text: opt,
            isCorrect: idx === rawQ.correctIndex
        }));
        for (let i = pairs.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
        }
        return {
            question: rawQ.question,
            shuffledOptions: pairs.map(p => p.text),
            correctLane: pairs.findIndex(p => p.isCorrect),
            explanation: rawQ.explanation,
            sourceRef: rawQ.sourceRef
        };
    }

    function startQuestionTimer() {
        stopQuestionTimer();
        srState.timerInterval = setInterval(() => {
            if (srState.phase !== 'playing' || srState.paused || srState.awaitingContinue || srState.exitConfirmOpen) return;
            if (srState.timeLeft > 0) {
                srState.timeLeft -= 1;
                updateTimerBadge();
                if (srState.timeLeft <= 0) {
                    handleQuestionTimeout();
                }
            }
        }, 1000);
    }

    function stopQuestionTimer() {
        if (srState.timerInterval) {
            clearInterval(srState.timerInterval);
            srState.timerInterval = null;
        }
    }

    function startStudyRun(questionsSource, isMistakesPractice = false) {
        if (!questionsSource || questionsSource.length === 0) return;

        srState.deck = questionsSource.map(q => ({ ...q, options: [...q.options] }));
        srState.currentIndex = 0;
        srState.score = 0;
        srState.hearts = 3;
        srState.streak = 0;
        srState.correctCount = 0;
        srState.wrongCount = 0;
        srState.flowersEarnedThisRun = 0;
        srState.mistakes = [];
        srState.paused = false;
        srState.awaitingContinue = false;
        srState.feedbackData = null;
        srState.exitConfirmOpen = false;
        srState.phase = 'playing';

        renderStudyRunDOM();

        setTimeout(() => {
            const canvasWrap = document.getElementById('sr-canvas-wrap');
            StudyRun3D.init(canvasWrap);
            loadQuestionIndex(0);
            StudyRunAudio.startMusic();
        }, 30);
    }

    function loadQuestionIndex(idx) {
        if (idx >= srState.deck.length || srState.hearts <= 0) {
            finishGame();
            return;
        }
        srState.currentIndex = idx;
        srState.currentQuestion = shuffleQuestionForRun(srState.deck[idx]);
        srState.awaitingContinue = false;
        srState.feedbackData = null;
        srState.timeLeft = srState.settings.timePerQuestion;

        StudyRun3D.setQuestionGates(srState.currentQuestion.shuffledOptions);
        // Start timer ONLY after question & all 3 answers are clearly displayed on screen
        updateGameHud();
        startQuestionTimer();
    }

    function confirmCurrentLane() {
        if (srState.phase !== 'playing' || srState.paused || srState.awaitingContinue || StudyRun3D.gateDashing) return;
        stopQuestionTimer();
        StudyRun3D.dashToGate((chosenLane) => {
            evaluateAnswer(chosenLane, false);
        });
    }

    function handleQuestionTimeout() {
        stopQuestionTimer();
        evaluateAnswer(-1, true);
    }

    function evaluateAnswer(chosenLane, isTimeout) {
        const q = srState.currentQuestion;
        if (!q) return;

        const isCorrect = !isTimeout && chosenLane === q.correctLane;
        const chosenText = isTimeout ? 'לא נבחרה תשובה (נגמר הזמן)' : q.shuffledOptions[chosenLane];
        const correctText = q.shuffledOptions[q.correctLane];

        if (isCorrect) {
            StudyRun3D.flashGateResult(chosenLane, true);
            StudyRunAudio.playSuccess();
            srState.correctCount += 1;
            srState.streak += 1;
            srState.score += 100;

            let bonusMsg = ENCOURAGEMENTS[srState.correctCount % ENCOURAGEMENTS.length];
            if (srState.streak > 0 && srState.streak % 3 === 0) {
                srState.score += 50;
                bonusMsg += ' 🔥 רצף של 3 תשובות נכונות: +50 נקודות בונוס!';
            }
            if (srState.correctCount % 5 === 0) {
                srState.flowersEarnedThisRun += 1;
                addFlowersToGarden(1);
                const sym = (typeof uiState !== 'undefined' && uiState.colorTheme === 'galaxy') ? '🌟' : '🌸';
                bonusMsg += ` ${sym} זכית ב-${sym === '🌟' ? 'כוכב' : 'פרח'} חדש לגינה האישית!`;
            }

            srState.awaitingContinue = true;
            srState.feedbackData = {
                isCorrect: true,
                chosenText,
                correctText,
                explanation: q.explanation,
                sourceRef: q.sourceRef,
                bonusMsg
            };
            updateGameHud();

            // Brief encouraging celebration before advancing automatically
            setTimeout(() => {
                if (srState.phase === 'playing' && srState.awaitingContinue && srState.feedbackData?.isCorrect) {
                    loadQuestionIndex(srState.currentIndex + 1);
                }
            }, 1350);
        } else {
            if (!isTimeout && chosenLane >= 0) {
                StudyRun3D.flashGateResult(chosenLane, false);
            }
            StudyRunAudio.playWrong();
            srState.wrongCount += 1;
            srState.streak = 0;
            srState.hearts = Math.max(0, srState.hearts - 1);

            srState.mistakes.push({
                question: q.question,
                options: [...srState.deck[srState.currentIndex].options],
                correctIndex: srState.deck[srState.currentIndex].correctIndex,
                chosenText,
                correctText,
                explanation: q.explanation,
                sourceRef: q.sourceRef
            });

            srState.awaitingContinue = true;
            srState.feedbackData = {
                isCorrect: false,
                isTimeout,
                chosenText,
                correctText,
                explanation: q.explanation,
                sourceRef: q.sourceRef
            };
            updateGameHud();
        }
    }

    function continueAfterFeedback() {
        if (srState.phase !== 'playing') return;
        if (srState.hearts <= 0) {
            finishGame();
        } else {
            loadQuestionIndex(srState.currentIndex + 1);
        }
    }

    function finishGame() {
        stopQuestionTimer();
        StudyRunAudio.stopMusic();
        StudyRun3D.destroy();
        srState.phase = 'results';
        renderStudyRunDOM();
    }

    // ------------------------------------------------------------------------
    // 8. KEYBOARD & TOUCH / SWIPE CONTROLS
    // ------------------------------------------------------------------------
    let touchStartX = 0;
    let touchStartY = 0;

    document.addEventListener('keydown', (e) => {
        if (typeof uiState === 'undefined' || uiState.currentTab !== 'study-run') return;
        if (srState.phase !== 'playing') return;
        // Ignore when typing inside an input/textarea
        if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

        if (e.key === 'ArrowRight') {
            e.preventDefault();
            StudyRun3D.moveLane(1);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            StudyRun3D.moveLane(-1);
        } else if (e.key === ' ') {
            e.preventDefault();
            StudyRun3D.jump();
        } else if (e.key === 'Enter') {
            if (srState.awaitingContinue && !srState.feedbackData?.isCorrect) {
                e.preventDefault();
                continueAfterFeedback();
            } else if (!srState.paused && !srState.awaitingContinue) {
                e.preventDefault();
                confirmCurrentLane();
            }
        }
    });

    function bindCanvasTouchHandlers() {
        const el = document.getElementById('sr-canvas-wrap');
        if (!el || el.dataset.touchBound) return;
        el.dataset.touchBound = '1';

        el.addEventListener('touchstart', (e) => {
            if (!e.touches || !e.touches[0]) return;
            touchStartX = e.touches[0].clientX;
            touchStartY = e.touches[0].clientY;
        }, { passive: true });

        el.addEventListener('touchend', (e) => {
            if (!e.changedTouches || !e.changedTouches[0]) return;
            const dx = e.changedTouches[0].clientX - touchStartX;
            const dy = e.changedTouches[0].clientY - touchStartY;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) {
                StudyRun3D.moveLane(dx > 0 ? 1 : -1);
            } else if (dy < -32) {
                StudyRun3D.jump();
            }
        }, { passive: true });
    }

    // ------------------------------------------------------------------------
    // 9. UI RENDERERS
    // ------------------------------------------------------------------------
    function formatSec(s) {
        const m = Math.floor(s / 60);
        const rem = s % 60;
        return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }

    function updateTimerBadge() {
        const el = document.getElementById('sr-hud-timer');
        if (!el) return;
        el.textContent = formatSec(srState.timeLeft);
        if (srState.timeLeft <= 10) {
            el.classList.add('text-rose-400', 'animate-pulse');
        } else {
            el.classList.remove('text-rose-400', 'animate-pulse');
        }
    }

    function updateGameHud() {
        const q = srState.currentQuestion;
        const total = srState.deck.length;
        const isGalaxy = (typeof uiState !== 'undefined' && uiState.colorTheme === 'galaxy');
        const flowerSym = isGalaxy ? '🌟' : '🌸';

        const qNumEl = document.getElementById('sr-hud-qnum');
        const qTextEl = document.getElementById('sr-hud-qtext');
        const scoreEl = document.getElementById('sr-hud-score');
        const heartsEl = document.getElementById('sr-hud-hearts');
        const flowersEl = document.getElementById('sr-hud-flowers');
        const lanesEl = document.getElementById('sr-hud-lanes');
        const muteEl = document.getElementById('sr-mute-btn');
        const pauseEl = document.getElementById('sr-pause-btn');
        const overlayEl = document.getElementById('sr-game-overlay');

        if (qNumEl) qNumEl.textContent = `שאלה ${srState.currentIndex + 1} מתוך ${total}`;
        if (qTextEl && q) qTextEl.textContent = q.question;
        if (scoreEl) scoreEl.textContent = srState.score;
        if (heartsEl) heartsEl.textContent = '❤️'.repeat(srState.hearts) + '🤍'.repeat(3 - srState.hearts);
        if (flowersEl) flowersEl.textContent = `${flowerSym} ${srState.flowersEarnedThisRun}`;
        updateTimerBadge();

        if (muteEl) {
            muteEl.textContent = StudyRunAudio.muted ? '🔇 מושתק' : '🔊 צליל';
        }
        if (pauseEl) {
            pauseEl.textContent = srState.paused ? '▶ המשך' : '⏸ השהיה';
        }

        // Lane selection cards (synced with 3D gates!)
        if (lanesEl && q) {
            const laneNames = ['שמאל', 'אמצע', 'ימין'];
            lanesEl.innerHTML = q.shuffledOptions.map((opt, idx) => {
                const active = StudyRun3D.lane === idx;
                return `
                    <button type="button" dir="rtl" onclick="window.StudyRunApp.pickLaneCard(${idx})"
                        class="text-right p-2.5 sm:p-3 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                            active
                                ? 'bg-indigo-600 text-white border-amber-300 ring-2 ring-amber-300 shadow-lg scale-[1.02]'
                                : 'bg-white/90 text-slate-900 border-white/60 hover:bg-white'
                        }">
                        <div class="min-w-0 flex-1">
                            <div class="text-[10px] font-bold ${active ? 'text-amber-200' : 'text-indigo-600'}">${laneNames[idx]}</div>
                            <div dir="auto" class="text-xs sm:text-sm font-bold leading-snug break-words">${escHtml(opt)}</div>
                        </div>
                        ${active ? '<span class="text-[11px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-300 text-slate-950 shrink-0">נבחר</span>' : ''}
                    </button>
                `;
            }).join('');
        }

        // Overlay for Pause, Exit Confirmation, or Explanation
        if (overlayEl) {
            if (srState.exitConfirmOpen) {
                overlayEl.classList.remove('hidden');
                overlayEl.innerHTML = `
                    <div class="calm-card border rounded-3xl p-6 max-w-md w-full text-center shadow-2xl space-y-4">
                        <div class="text-3xl">⚠️</div>
                        <h3 class="text-lg font-extrabold">יציאה מהמשחק</h3>
                        <p class="text-sm text-muted">האם לצאת מהמשחק הנוכחי? ההתקדמות בסיבוב זה לא תישמר.</p>
                        <div class="flex gap-3 justify-center pt-2">
                            <button type="button" onclick="window.StudyRunApp.confirmExit(true)" class="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm">כן, צא מהמשחק</button>
                            <button type="button" onclick="window.StudyRunApp.confirmExit(false)" class="px-5 py-2.5 rounded-xl calm-subtle border font-bold text-sm">המשך לשחק</button>
                        </div>
                    </div>
                `;
            } else if (srState.paused) {
                overlayEl.classList.remove('hidden');
                overlayEl.innerHTML = `
                    <div class="calm-card border rounded-3xl p-6 max-w-sm w-full text-center shadow-2xl space-y-4">
                        <div class="text-3xl">⏸️</div>
                        <h3 class="text-xl font-extrabold">המשחק מושהה</h3>
                        <p class="text-xs text-muted">הטיימר עצור. מוכנה להמשיך לרוץ?</p>
                        <button type="button" onclick="window.StudyRunApp.togglePause()" class="w-full py-3 rounded-xl btn-theme-primary font-bold text-sm">▶ המשך משחק</button>
                    </div>
                `;
            } else if (srState.awaitingContinue && srState.feedbackData) {
                const fb = srState.feedbackData;
                overlayEl.classList.remove('hidden');
                if (fb.isCorrect) {
                    overlayEl.innerHTML = `
                        <div class="rounded-3xl p-6 max-w-md w-full text-center shadow-2xl border-2 border-emerald-300 bg-emerald-600/95 text-white space-y-2 fade-in">
                            <div class="text-4xl">🎉</div>
                            <h3 class="text-xl font-extrabold">תשובה נכונה! +100 נקודות</h3>
                            <p class="text-sm font-semibold text-emerald-50">${escHtml(fb.bonusMsg)}</p>
                            <p class="text-xs text-emerald-100/90 mt-1">${escHtml(fb.explanation)}</p>
                        </div>
                    `;
                } else {
                    overlayEl.innerHTML = `
                        <div class="calm-card border-2 border-rose-400 rounded-3xl p-6 max-w-lg w-full shadow-2xl space-y-3.5 text-right fade-in">
                            <div class="flex items-center justify-between">
                                <span class="px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-xs font-extrabold">
                                    ${fb.isTimeout ? '⏱️ נגמר הזמן (-1 ❤️)' : '❌ תשובה שגויה (-1 ❤️)'}
                                </span>
                                <span class="text-xs font-bold text-muted">לבבות שנותרו: ${'❤️'.repeat(srState.hearts)}${'🤍'.repeat(3 - srState.hearts)}</span>
                            </div>
                            <div class="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-xs text-rose-900">
                                <strong>הבחירה שלך:</strong> ${escHtml(fb.chosenText)}
                            </div>
                            <div class="p-3.5 rounded-xl bg-emerald-50/90 border border-emerald-300 text-sm text-emerald-950">
                                <strong>✓ התשובה הנכונה:</strong> ${escHtml(fb.correctText)}
                            </div>
                            <div class="p-3.5 rounded-xl calm-subtle border text-xs sm:text-sm leading-relaxed">
                                <strong>💡 הסבר:</strong> ${escHtml(fb.explanation)}
                                <div class="mt-1.5 text-[11px] text-theme-accent font-semibold">📎 מקור: ${escHtml(fb.sourceRef)}</div>
                            </div>
                            <button type="button" onclick="window.StudyRunApp.continueNext()" class="w-full py-3 rounded-xl btn-theme-primary font-extrabold text-sm shadow-md">
                                ${srState.hearts <= 0 ? 'הצג סיכום תוצאות' : 'המשך לשאלה הבאה ←'}
                            </button>
                        </div>
                    `;
                }
            } else {
                overlayEl.classList.add('hidden');
                overlayEl.innerHTML = '';
            }
        }
    }

    function escHtml(v) {
        return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function renderMaterialsPanel() {
        const selectedCount = srState.materials.filter(m => m.checked).length;
        const hasAIKey = Boolean((typeof sfKey !== 'undefined' && sfKey) || srState.apiKey || getProxyEndpoint());

        return `
            <div class="calm-card border rounded-3xl p-4 sm:p-5 space-y-4 shadow-sm">
                <div class="flex items-center justify-between gap-2">
                    <div>
                        <h2 class="text-base sm:text-lg font-extrabold flex items-center gap-2">
                            <span>📚</span>
                            <span>חומרי הלימוד שלי</span>
                        </h2>
                        <p class="text-[11px] text-muted">נשמרים באופן פרטי בחשבון שלך בלבד (${srState.materials.length} קבצים)</p>
                    </div>
                    <button type="button" onclick="window.StudyRunApp.toggleDrawer(false)" class="lg:hidden p-1.5 rounded-xl calm-subtle border text-xs font-bold">✕ סגור</button>
                </div>

                <!-- Upload & Manual Text Buttons -->
                <div class="flex flex-wrap gap-2">
                    <label class="flex-1 cursor-pointer py-2.5 px-3 rounded-xl btn-theme-primary text-xs font-extrabold text-center shadow-sm transition flex items-center justify-center gap-1.5">
                        <span>+ הוספת קובץ</span>
                        <input id="sr-file-input" type="file" multiple accept=".pdf,.pptx,.docx,.txt,.md,.csv,image/*" class="hidden" onchange="window.StudyRunApp.handleFiles(this.files)">
                    </label>
                    <button type="button" onclick="window.StudyRunApp.toggleManualText()" class="py-2.5 px-3 rounded-xl calm-subtle border text-xs font-bold hover:border-indigo-400 transition">
                        📝 הדבקת טקסט
                    </button>
                </div>
                <div class="text-[11px] text-muted">תומך ב-PDF, PowerPoint (.pptx), Word (.docx), תמונות וטקסט</div>

                ${srState.showManualText ? `
                    <div class="p-3 rounded-2xl calm-subtle border space-y-2 fade-in">
                        <input id="sr-manual-title" type="text" placeholder="כותרת הקטע (למשל: סיכום הרצאה 4)" class="w-full px-3 py-2 text-xs rounded-xl border calm-input">
                        <textarea id="sr-manual-body" rows="4" placeholder="הדביקי כאן טקסט מתוך מצגת, סיכום או תרגיל..." class="w-full px-3 py-2 text-xs rounded-xl border calm-input"></textarea>
                        <div class="flex gap-2">
                            <button type="button" onclick="window.StudyRunApp.saveManualText()" class="flex-1 py-2 rounded-xl btn-theme-primary text-xs font-bold">שמור טקסט</button>
                            <button type="button" onclick="window.StudyRunApp.toggleManualText()" class="px-3 py-2 rounded-xl calm-card border text-xs font-bold">ביטול</button>
                        </div>
                    </div>
                ` : ''}

                <!-- Saved Materials List -->
                <div class="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                    ${srState.materials.length === 0 ? `
                        <div class="text-center py-5 px-3 rounded-2xl calm-subtle border text-xs text-muted">
                            עדיין לא הועלו חומרי לימוד. העלי קובץ אחד או יותר, או נסי את <strong>מצב ההדגמה</strong> למטה.
                        </div>
                    ` : srState.materials.map(m => `
                        <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl calm-subtle border text-xs">
                            <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                <input type="checkbox" ${m.checked ? 'checked' : ''} onchange="window.StudyRunApp.toggleMaterial('${m.id}')" class="w-4 h-4 accent-indigo-600 shrink-0">
                                <div class="min-w-0">
                                    <div class="font-bold truncate">${escHtml(m.name)}</div>
                                    <div class="text-[10px] text-muted truncate">${escHtml(m.metaInfo || m.kind)}</div>
                                </div>
                            </label>
                            <button type="button" onclick="window.StudyRunApp.removeMaterial('${m.id}')" class="p-1 text-rose-500 hover:bg-rose-50 rounded-lg shrink-0" title="הסרת קובץ">✕</button>
                        </div>
                    `).join('')}
                </div>

                <!-- AI Connection (Secure Proxy or In-Memory Key) -->
                <details ${srState.showAIConfig ? 'open' : ''} class="rounded-2xl calm-subtle border p-3 text-xs">
                    <summary class="cursor-pointer font-bold flex items-center justify-between">
                        <span>🤖 חיבור בינה מלאכותית (AI)</span>
                        <span class="${hasAIKey ? 'text-emerald-600' : 'text-amber-600'}">${hasAIKey ? 'מחובר ✓' : 'נדרש חיבור'}</span>
                    </summary>
                    <div class="mt-2.5 space-y-2">
                        <div>
                            <label class="block text-[10px] font-bold text-muted mb-1">כתובת שרת AI מאובטח (מומלץ לייצור)</label>
                            <input type="url" value="${escHtml(srState.proxyUrl)}" onchange="window.StudyRunApp.setProxyUrl(this.value)" placeholder="https://your-server.example/api/generate" class="w-full px-2.5 py-1.5 rounded-lg border calm-input text-xs">
                        </div>
                        <div>
                            <label class="block text-[10px] font-bold text-muted mb-1">או מפתח Gemini אישי (נשמר בזיכרון העמוד בלבד)</label>
                            <input type="password" value="${escHtml((typeof sfKey !== 'undefined' && sfKey) ? sfKey : srState.apiKey)}" onchange="window.StudyRunApp.setApiKey(this.value)" placeholder="AIza..." class="w-full px-2.5 py-1.5 rounded-lg border calm-input text-xs">
                        </div>
                    </div>
                </details>

                <!-- Game Settings -->
                <div class="pt-3 border-t space-y-3" style="border-color: var(--border-calm);">
                    <h3 class="text-xs font-extrabold text-theme-accent">⚙️ הגדרות משחק (${selectedCount} קבצים מסומנים)</h3>

                    <div>
                        <label class="block text-[11px] font-bold mb-1">מספר שאלות</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${[10, 20, 30].map(n => `
                                <button type="button" onclick="window.StudyRunApp.setSetting('questionCount', ${n})"
                                    class="py-1.5 rounded-xl border text-xs font-bold transition ${srState.settings.questionCount === n ? 'btn-theme-primary border-transparent' : 'calm-subtle'}">
                                    ${n}
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    <div>
                        <label class="block text-[11px] font-bold mb-1">רמת קושי</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${['קלה', 'בינונית', 'קשה'].map(d => `
                                <button type="button" onclick="window.StudyRunApp.setSetting('difficulty', '${d}')"
                                    class="py-1.5 rounded-xl border text-xs font-bold transition ${srState.settings.difficulty === d ? 'btn-theme-primary border-transparent' : 'calm-subtle'}">
                                    ${d}
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    <div>
                        <label class="block text-[11px] font-bold mb-1">זמן לכל שאלה</label>
                        <div class="grid grid-cols-3 gap-1.5">
                            ${[{ v: 40, label: '40 שניות' }, { v: 60, label: 'דקה' }, { v: 120, label: '2 דקות' }].map(t => `
                                <button type="button" onclick="window.StudyRunApp.setSetting('timePerQuestion', ${t.v})"
                                    class="py-1.5 rounded-xl border text-xs font-bold transition ${srState.settings.timePerQuestion === t.v ? 'btn-theme-primary border-transparent' : 'calm-subtle'}">
                                    ${t.label}
                                </button>
                            `).join('')}
                        </div>
                    </div>

                    ${srState.isGenerating ? `
                        <div class="p-3.5 rounded-2xl calm-subtle border text-center space-y-2">
                            <div class="inline-block w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                            <div class="text-xs font-bold text-theme-accent">המערכת מנתחת את חומרי הלימוד ויוצרת שאלות...</div>
                        </div>
                    ` : ''}

                    ${srState.statusMessage ? `
                        <div class="p-3 rounded-2xl text-xs font-semibold leading-relaxed border ${
                            srState.statusMessage.type === 'error'
                                ? 'bg-rose-50/90 border-rose-300 text-rose-800'
                                : 'bg-emerald-50/90 border-emerald-300 text-emerald-900'
                        }">
                            ${escHtml(srState.statusMessage.text)}
                        </div>
                    ` : ''}

                    <div class="grid grid-cols-1 gap-2 pt-1">
                        <button type="button" onclick="window.StudyRunApp.generateQuestions()" ${srState.isGenerating ? 'disabled' : ''}
                            class="w-full py-2.5 rounded-xl calm-card border-2 border-indigo-400 hover:border-indigo-500 text-xs font-extrabold transition disabled:opacity-50">
                            ✨ יצירת שאלות
                        </button>
                        <button type="button" onclick="window.StudyRunApp.startGame()" ${!srState.questionsReady || srState.isGenerating ? 'disabled' : ''}
                            class="w-full py-3 rounded-xl btn-theme-primary text-sm font-extrabold shadow-md transition disabled:opacity-40 disabled:cursor-not-allowed">
                            🚀 התחלת משחק
                        </button>
                        <button type="button" onclick="window.StudyRunApp.startDemo()" ${srState.isGenerating ? 'disabled' : ''}
                            class="w-full py-2 rounded-xl calm-subtle border text-xs font-bold hover:border-amber-400 transition">
                            🎮 מצב הדגמה (שאלות מוכנות)
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    function renderStageArea() {
        const isGalaxy = (typeof uiState !== 'undefined' && uiState.colorTheme === 'galaxy');
        const flowerSym = isGalaxy ? '🌟' : '🌸';
        const gardenTotal = loadUserGarden();

        if (srState.phase === 'playing') {
            return `
                <div class="relative rounded-3xl overflow-hidden border shadow-xl bg-slate-950 flex flex-col" style="border-color: var(--border-calm); min-height: 560px;">
                    <!-- Top Gameplay HUD -->
                    <div class="relative z-20 p-3 sm:p-4 bg-gradient-to-b from-slate-950/90 via-slate-900/80 to-slate-900/50 text-white space-y-2.5 border-b border-white/10">
                        <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                            <div class="flex flex-wrap items-center gap-2">
                                <span id="sr-hud-qnum" class="px-2.5 py-1 rounded-full bg-indigo-500/80">שאלה 1 מתוך ${srState.deck.length}</span>
                                <span class="px-2.5 py-1 rounded-full bg-white/15">⏱️ <span id="sr-hud-timer" class="font-mono">${formatSec(srState.timeLeft)}</span></span>
                                <span class="px-2.5 py-1 rounded-full bg-amber-500/25 text-amber-200">⭐ <span id="sr-hud-score">0</span></span>
                                <span id="sr-hud-hearts" class="px-2 py-1 rounded-full bg-white/10">❤️❤️❤️</span>
                                <span id="sr-hud-flowers" class="px-2.5 py-1 rounded-full bg-pink-500/25 text-pink-100">${flowerSym} 0</span>
                            </div>
                            <div class="flex items-center gap-1.5">
                                <button id="sr-mute-btn" type="button" onclick="window.StudyRunApp.toggleMute()" class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 transition">🔊 צליל</button>
                                <button id="sr-pause-btn" type="button" onclick="window.StudyRunApp.togglePause()" class="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 transition">⏸ השהיה</button>
                                <button type="button" onclick="window.StudyRunApp.requestExit()" class="px-2.5 py-1 rounded-lg bg-rose-500/70 hover:bg-rose-600 transition">✕ יציאה</button>
                            </div>
                        </div>

                        <!-- Current Question Box -->
                        <div class="p-3 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 text-sm sm:text-base font-extrabold leading-snug text-center">
                            <span id="sr-hud-qtext"></span>
                        </div>

                        <!-- Synced 3-Lane Answer Cards (Left-to-Right aligned directly above 3D gates) -->
                        <div id="sr-hud-lanes" dir="ltr" class="grid grid-cols-3 gap-2"></div>
                    </div>

                    <!-- 3D Three.js Canvas -->
                    <div id="sr-canvas-wrap" class="relative flex-1 w-full" style="min-height: 360px; height: 420px;"></div>

                    <!-- Touch / Quick Action Bar -->
                    <div class="relative z-20 p-2.5 bg-slate-950/85 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-white">
                        <div dir="ltr" class="flex items-center gap-1.5">
                            <button type="button" onclick="window.StudyRunApp.moveLane(-1)" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-bold text-xs">← שמאלה</button>
                            <button type="button" onclick="window.StudyRunApp.jump()" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-bold text-xs">⬆ קפיצה (Space)</button>
                            <button type="button" onclick="window.StudyRunApp.moveLane(1)" class="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 font-bold text-xs">ימינה →</button>
                        </div>
                        <button type="button" onclick="window.StudyRunApp.confirmAnswer()" class="flex-1 sm:flex-initial px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md transition">
                            ✓ אישור תשובה נבחרת (Enter)
                        </button>
                    </div>

                    <!-- In-Game Overlay (Feedback / Pause / Exit Confirm) -->
                    <div id="sr-game-overlay" class="hidden absolute inset-0 z-30 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"></div>
                </div>
            `;
        }

        if (srState.phase === 'results') {
            const totalAnswered = srState.correctCount + srState.wrongCount;
            const pct = totalAnswered > 0 ? Math.round((srState.correctCount / totalAnswered) * 100) : 0;

            return `
                <div class="calm-card border rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl fade-in">
                    <div class="text-center space-y-2">
                        <div class="text-4xl">${pct >= 70 ? '🏆' : '🌟'}</div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold">סיכום משחק – Study Run</h2>
                        <p class="text-xs sm:text-sm text-muted">כל משחק מחזק את הזיכרון ומצמיח את הגינה האישית שלך</p>
                    </div>

                    <!-- Summary Metrics -->
                    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-center">
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">ניקוד סופי</div>
                            <div class="text-2xl font-extrabold text-theme-accent">${srState.score}</div>
                        </div>
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">שאלות שנענו</div>
                            <div class="text-2xl font-extrabold">${totalAnswered}</div>
                        </div>
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">תשובות נכונות</div>
                            <div class="text-2xl font-extrabold text-emerald-600">${srState.correctCount}</div>
                        </div>
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">תשובות שגויות</div>
                            <div class="text-2xl font-extrabold text-rose-600">${srState.wrongCount}</div>
                        </div>
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">אחוז הצלחה</div>
                            <div class="text-2xl font-extrabold">${pct}%</div>
                        </div>
                        <div class="calm-subtle border rounded-2xl p-3.5">
                            <div class="text-[11px] text-muted">פרחים במשחק / בגינה</div>
                            <div class="text-xl font-extrabold">${flowerSym} ${srState.flowersEarnedThisRun} <span class="text-xs text-muted">(${gardenTotal})</span></div>
                        </div>
                    </div>

                    <!-- Missed Questions Review -->
                    <div class="space-y-3">
                        <h3 class="text-base font-extrabold flex items-center gap-2">
                            <span>📝</span>
                            <span>חזרה על טעויות (${srState.mistakes.length})</span>
                        </h3>
                        ${srState.mistakes.length === 0 ? `
                            <div class="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-sm font-bold text-center">
                                מדהים! ענית נכון על כל השאלות ללא טעויות 🎉
                            </div>
                        ` : `
                            <div class="space-y-3 max-h-80 overflow-y-auto pr-1">
                                ${srState.mistakes.map((m, i) => `
                                    <div class="p-4 rounded-2xl calm-subtle border space-y-2 text-xs sm:text-sm">
                                        <div class="font-extrabold">${i + 1}. ${escHtml(m.question)}</div>
                                        <div class="text-rose-600"><strong>התשובה שבחרת:</strong> ${escHtml(m.chosenText)}</div>
                                        <div class="text-emerald-700"><strong>התשובה הנכונה:</strong> ${escHtml(m.correctText)}</div>
                                        <div class="text-muted"><strong>הסבר:</strong> ${escHtml(m.explanation)}</div>
                                        <div class="text-[11px] text-theme-accent font-semibold">📎 מקור: ${escHtml(m.sourceRef)}</div>
                                    </div>
                                `).join('')}
                            </div>
                        `}
                    </div>

                    <!-- 5 Required End-of-Game Buttons -->
                    <div class="flex flex-wrap gap-2.5 pt-2">
                        <button type="button" onclick="window.StudyRunApp.replaySame()" class="px-4 py-2.5 rounded-xl btn-theme-primary font-bold text-xs sm:text-sm">🔁 משחק חוזר</button>
                        <button type="button" onclick="window.StudyRunApp.practiceMistakes()" ${srState.mistakes.length === 0 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm disabled:opacity-40 disabled:cursor-not-allowed">🎯 תרגול טעויות בלבד</button>
                        <button type="button" onclick="window.StudyRunApp.generateQuestionsAndSetup()" class="px-4 py-2.5 rounded-xl calm-subtle border hover:border-indigo-400 font-bold text-xs sm:text-sm">✨ יצירת שאלות חדשות</button>
                        <button type="button" onclick="window.StudyRunApp.backToSetup()" class="px-4 py-2.5 rounded-xl calm-subtle border hover:border-indigo-400 font-bold text-xs sm:text-sm">⚙️ שינוי הגדרות המשחק</button>
                        <button type="button" onclick="navigateTo('home')" class="px-4 py-2.5 rounded-xl calm-subtle border hover:border-indigo-400 font-bold text-xs sm:text-sm">🏠 חזרה לעמוד הראשי</button>
                    </div>
                </div>
            `;
        }

        // Default 'setup' welcome preview stage
        return `
            <div class="calm-card border rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-lg" style="min-height: 520px;">
                <div class="rounded-2xl p-6 text-white relative overflow-hidden" style="background: var(--banner-bg);">
                    <div class="relative z-10 space-y-2">
                        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-xs font-bold">
                            <span>🏃‍♀️✨ משחקי למידה תלת-ממד</span>
                            <span>•</span>
                            <span>הגינה שלך: ${flowerSym} ${gardenTotal}</span>
                        </div>
                        <h2 class="text-2xl sm:text-3xl font-extrabold">Study Run — רוץ, בחר ולמד!</h2>
                        <p class="text-xs sm:text-sm text-white/90 max-w-2xl leading-relaxed">
                            העלי את המצגות, הסיכומים או התמונות שלך בחלונית "חומרי הלימוד שלי", בחרי הגדרות וצאי לריצה תלת-ממדית בין שערי התשובות.
                            כל 5 תשובות נכונות מצמיחות ${isGalaxy ? 'כוכב חדש' : 'פרח חדש'} בגינה האישית שלך!
                        </p>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div class="p-4 rounded-2xl calm-subtle border space-y-1.5">
                        <div class="text-xl">⌨️ / 📱</div>
                        <div class="font-extrabold text-sm">שליטה חלקה</div>
                        <div class="text-xs text-muted">חצים ימינה/שמאלה ורווח לקפיצה במחשב, או החלקה ולחצני מגע בנייד.</div>
                    </div>
                    <div class="p-4 rounded-2xl calm-subtle border space-y-1.5">
                        <div class="text-xl">🧠</div>
                        <div class="font-extrabold text-sm">שאלות מהחומר שלך בלבד</div>
                        <div class="text-xs text-muted">ה-AI מנתח PDF, PowerPoint, Word, תמונות וטקסט — עם הפניה למקור והסבר מלא.</div>
                    </div>
                    <div class="p-4 rounded-2xl calm-subtle border space-y-1.5">
                        <div class="text-xl">${flowerSym}</div>
                        <div class="font-extrabold text-sm">לבבות, ניקוד וגינה</div>
                        <div class="text-xs text-muted">3 לבבות, +100 נק׳ לתשובה, +50 בונוס לרצף של 3, ופרח חדש כל 5 תשובות נכונות!</div>
                    </div>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl calm-subtle border">
                    <div class="text-xs sm:text-sm">
                        ${srState.questionsReady
                            ? `<strong class="text-emerald-600">✓ יש ${srState.generatedQuestions.length} שאלות מוכנות!</strong> לחצי על "התחלת משחק" כדי להיכנס למסלול התלת-ממדי.`
                            : `<strong>מוכנה להתחיל?</strong> העלי קבצים ולחצי על "יצירת שאלות", או נסי מיד את <strong>מצב ההדגמה</strong>.`}
                    </div>
                    <div class="flex gap-2">
                        ${srState.questionsReady ? `
                            <button type="button" onclick="window.StudyRunApp.startGame()" class="px-5 py-2.5 rounded-xl btn-theme-primary font-extrabold text-xs sm:text-sm shadow-md">🚀 התחלת משחק</button>
                        ` : `
                            <button type="button" onclick="window.StudyRunApp.startDemo()" class="px-5 py-2.5 rounded-xl btn-theme-primary font-extrabold text-xs sm:text-sm shadow-md">🎮 הפעל מצב הדגמה</button>
                        `}
                    </div>
                </div>
            </div>
        `;
    }

    function renderStudyRunView() {
        const currentUserKey = getUserKey();
        if (srState.loadedForUserKey !== currentUserKey) {
            srState.loadedForUserKey = currentUserKey;
            srState.materials = [];
            srState.questionsReady = false;
            srState.generatedQuestions = [];
            srState.statusMessage = null;
            srState.phase = 'setup';
            loadUserMaterials(currentUserKey).then(list => {
                if (srState.loadedForUserKey === currentUserKey) {
                    srState.materials = list;
                    if (typeof uiState !== 'undefined' && uiState.currentTab === 'study-run') {
                        renderStudyRunDOM();
                    }
                }
            });
        }

        setTimeout(() => bindCanvasTouchHandlers(), 0);

        return `
            <div id="study-run-root" class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="brand-en text-xs font-bold uppercase tracking-wider text-theme-accent">Study Run • 3D Learning Game</span>
                        <h1 class="text-2xl sm:text-3xl font-extrabold">משחקי למידה – Study Run</h1>
                    </div>
                    ${srState.phase !== 'playing' ? `
                        <button type="button" onclick="window.StudyRunApp.toggleDrawer(true)" class="lg:hidden px-4 py-2 rounded-xl btn-theme-primary text-xs font-extrabold shadow-sm">
                            📚 חומרי הלימוד והגדרות (${srState.materials.length})
                        </button>
                    ` : ''}
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <!-- Side Panel: My Study Materials & Settings -->
                    <aside class="lg:col-span-4 ${srState.drawerOpen ? 'fixed inset-0 z-50 bg-black/50 p-4 overflow-y-auto lg:static lg:bg-transparent lg:p-0' : 'hidden lg:block'}">
                        <div class="${srState.drawerOpen ? 'max-w-md mx-auto' : ''}">
                            ${renderMaterialsPanel()}
                        </div>
                    </aside>

                    <!-- Main Stage: 3D Runner / Setup / Results -->
                    <section class="lg:col-span-8 min-w-0">
                        ${renderStageArea()}
                    </section>
                </div>
            </div>
        `;
    }

    function renderStudyRunDOM() {
        const root = document.getElementById('study-run-root');
        if (!root) {
            if (typeof renderContent === 'function') renderContent();
            return;
        }
        const wrapper = document.createElement('div');
        wrapper.innerHTML = renderStudyRunView();
        const freshRoot = wrapper.firstElementChild;
        root.replaceWith(freshRoot);
        if (typeof lucide !== 'undefined') lucide.createIcons();
        bindCanvasTouchHandlers();
    }

    // ------------------------------------------------------------------------
    // 10. PUBLIC API HOOKS FOR UI & APP INTEGRATION
    // ------------------------------------------------------------------------
    window.renderStudyRunView = renderStudyRunView;
    window.getStudyRunGardenCount = loadUserGarden;
    window.addFlowersToPersonalGarden = addFlowersToGarden;
    window.resetStudyRunSessionState = function () {
        stopQuestionTimer();
        StudyRunAudio.stopMusic();
        StudyRun3D.destroy();
        srState.loadedForUserKey = null;
        srState.materials = [];
        srState.generatedQuestions = [];
        srState.questionsReady = false;
        srState.phase = 'setup';
        srState.statusMessage = null;
    };

    window.StudyRunApp = {        resetForUserSwitch() {
            window.resetStudyRunSessionState();
        },
        onThemeChanged() {
            if (srState.phase !== 'playing') renderStudyRunDOM();
        },
        async parseUploadedFile(file) {
            const parsed = await parseStudyFile(file);
            return {
                id: crypto.randomUUID(),
                name: file.name,
                mimeType: file.type,
                sizeBytes: file.size,
                ...parsed,
                selected: true
            };
        },
        async handleFiles(fileList) {
            if (!fileList || !fileList.length) return;
            const userKey = getUserKey();
            let added = 0;
            for (const file of Array.from(fileList)) {
                try {
                    const parsed = await parseStudyFile(file);
                    const item = {
                        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                        storageKey: `${userKey}::${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                        userKey,
                        name: file.name,
                        kind: parsed.kind,
                        metaInfo: parsed.metaInfo,
                        extractedText: parsed.extractedText,
                        inlineData: parsed.inlineData,
                        checked: true,
                        addedAt: Date.now()
                    };
                    item.storageKey = `${userKey}::${item.id}`;
                    await saveUserMaterial(item);
                    srState.materials.push(item);
                    added++;
                } catch (err) {
                    srState.statusMessage = { type: 'error', text: err.message };
                }
            }
            if (added > 0) {
                srState.questionsReady = false;
                srState.statusMessage = { type: 'success', text: `נוספו ${added} קבצים לחומרי הלימוד הפרטיים שלך.` };
                if (typeof openToast === 'function') openToast(`נוספו ${added} קבצים בהצלחה!`);
            }
            renderStudyRunDOM();
        },
        toggleManualText() {
            srState.showManualText = !srState.showManualText;
            renderStudyRunDOM();
        },
        async saveManualText() {
            const titleEl = document.getElementById('sr-manual-title');
            const bodyEl = document.getElementById('sr-manual-body');
            const body = (bodyEl ? bodyEl.value : '').trim();
            if (body.length < 15) {
                srState.statusMessage = { type: 'error', text: 'אנא הדביקי טקסט לימודי משמעותי (לפחות 15 תווים).' };
                renderStudyRunDOM();
                return;
            }
            const title = (titleEl ? titleEl.value : '').trim() || `טקסט ידני (${new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })})`;
            const userKey = getUserKey();
            const id = `manual_${Date.now()}`;
            const item = {
                id,
                storageKey: `${userKey}::${id}`,
                userKey,
                name: title,
                kind: 'manual',
                metaInfo: `טקסט ידני • ${body.length.toLocaleString()} תווים`,
                extractedText: body,
                inlineData: null,
                checked: true,
                addedAt: Date.now()
            };
            await saveUserMaterial(item);
            srState.materials.push(item);
            srState.showManualText = false;
            srState.questionsReady = false;
            srState.statusMessage = { type: 'success', text: `הטקסט "${title}" נשמר בחומרי הלימוד שלך.` };
            renderStudyRunDOM();
        },
        toggleMaterial(id) {
            const m = srState.materials.find(x => x.id === id);
            if (!m) return;
            m.checked = !m.checked;
            m.storageKey = `${getUserKey()}::${m.id}`;
            saveUserMaterial(m);
            srState.questionsReady = false;
            renderStudyRunDOM();
        },
        async removeMaterial(id) {
            const userKey = getUserKey();
            await deleteUserMaterial(userKey, id);
            srState.materials = srState.materials.filter(x => x.id !== id);
            srState.questionsReady = false;
            renderStudyRunDOM();
        },
        setProxyUrl(val) {
            srState.proxyUrl = (val || '').trim();
        },
        setApiKey(val) {
            srState.apiKey = (val || '').trim();
            if (typeof sfKey !== 'undefined') {
                sfKey = srState.apiKey;
            }
        },
        setSetting(key, value) {
            srState.settings[key] = value;
            if (key === 'questionCount') srState.questionsReady = false;
            renderStudyRunDOM();
        },
        toggleDrawer(open) {
            srState.drawerOpen = Boolean(open);
            renderStudyRunDOM();
        },
        generateQuestions() {
            srState.drawerOpen = false;
            generateQuestionsFromMaterials();
        },
        startGame() {
            if (!srState.questionsReady || !srState.generatedQuestions.length) return;
            srState.drawerOpen = false;
            startStudyRun(srState.generatedQuestions, false);
        },
        startDemo() {
            srState.drawerOpen = false;
            const demoQs = buildDemoQuestions(srState.settings.questionCount);
            srState.generatedQuestions = demoQs;
            srState.isDemoMode = true;
            srState.questionsReady = true;
            startStudyRun(demoQs, false);
        },
        moveLane(delta) {
            StudyRun3D.moveLane(delta);
        },
        pickLaneCard(idx) {
            if (StudyRun3D.lane === idx) {
                confirmCurrentLane();
            } else {
                StudyRun3D.setLane(idx);
            }
        },
        jump() {
            StudyRun3D.jump();
        },
        confirmAnswer() {
            confirmCurrentLane();
        },
        continueNext() {
            continueAfterFeedback();
        },
        togglePause() {
            if (srState.phase !== 'playing') return;
            srState.paused = !srState.paused;
            updateGameHud();
        },
        toggleMute() {
            StudyRunAudio.toggleMute();
        },
        requestExit() {
            srState.exitConfirmOpen = true;
            updateGameHud();
        },
        confirmExit(yes) {
            srState.exitConfirmOpen = false;
            if (yes) {
                stopQuestionTimer();
                StudyRunAudio.stopMusic();
                StudyRun3D.destroy();
                srState.phase = 'setup';
                renderStudyRunDOM();
            } else {
                updateGameHud();
            }
        },
        replaySame() {
            startStudyRun(srState.deck, false);
        },
        practiceMistakes() {
            if (!srState.mistakes.length) return;
            const mistakeDeck = srState.mistakes.map(m => ({
                question: m.question,
                options: m.options,
                correctIndex: m.correctIndex,
                explanation: m.explanation,
                sourceRef: m.sourceRef
            }));
            startStudyRun(mistakeDeck, true);
        },
        generateQuestionsAndSetup() {
            srState.phase = 'setup';
            if (srState.isDemoMode && srState.materials.filter(m => m.checked).length === 0) {
                srState.generatedQuestions = buildDemoQuestions(srState.settings.questionCount);
                srState.questionsReady = true;
                srState.statusMessage = { type: 'success', text: 'נטענו שאלות הדגמה חדשות.' };
                renderStudyRunDOM();
            } else {
                renderStudyRunDOM();
                generateQuestionsFromMaterials();
            }
        },
        backToSetup() {
            srState.phase = 'setup';
            renderStudyRunDOM();
        },
        onLeaveTab() {
            if (srState.phase === 'playing') {
                stopQuestionTimer();
                StudyRunAudio.stopMusic();
                StudyRun3D.destroy();
                srState.phase = 'setup';
            }
        }
    };
})();
