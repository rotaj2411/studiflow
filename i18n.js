(() => {
'use strict';
const entries = `
aiChatOnline|זמין|متاح|Online
aiChatPlaceholder|שאלו שאלה|اسأل سؤالاً|Ask a question
aiChatTitle|עוזר למידה|مساعد الدراسة|Study assistant
aiClearChat|נקה שיחה|امسح المحادثة|Clear chat
authForgotSub|שחזור גישה לחשבון|استعادة الوصول للحساب|Recover account access
authForgotTitle|שכחתי סיסמה|نسيت كلمة المرور|Forgot password
authLoginSub|ברוכים השבים ל-StudiFlow|أهلاً بعودتك إلى StudiFlow|Welcome back to StudiFlow
authLoginTitle|כניסה|تسجيل الدخول|Sign in
authRegisterSub|צרו חשבון לימודים אישי|أنشئ حسابك الدراسي|Create your study account
authRegisterTitle|הרשמה|إنشاء حساب|Register
brandTagline|לומדים בקצב שלך|تعلّم على وتيرتك|Study at your pace
breadcrumbRoot|ראשי|الرئيسية|Home
btnApplyReset|עדכן סיסמה|حدّث كلمة المرور|Reset password
btnBackToLogin|חזרה לכניסה|العودة للدخول|Back to sign in
btnFocusActive|ריכוז פעיל|التركيز مفعّل|Focus active
btnFocusMode|מצב ריכוז|وضع التركيز|Focus mode
btnForgot|שכחתי סיסמה|نسيت كلمة المرور|Forgot password
btnLogin|כניסה|تسجيل الدخول|Sign in
btnLogout|יציאה|تسجيل الخروج|Sign out
btnProfile|פרופיל|الملف الشخصي|Profile
btnRegister|הרשמה|إنشاء حساب|Register
btnSendReset|שלח קוד|أرسل رمزاً|Send code
buddyHint|לחצו לעידוד|اضغط للتشجيع|Tap for encouragement
buddyTitle|חבר הלמידה|رفيق الدراسة|Study buddy
ctaLogin|כניסה לחשבון|الدخول لحسابي|Sign in
ctaRegister|התחילו ללמוד|ابدأ الدراسة|Start studying
dashboardSubtitle|כל כלי הלמידה במקום אחד|كل أدوات الدراسة في مكان واحد|All study tools in one place
daysLeft|ימים נותרו|أيام متبقية|days left
dykSource|מקור|المصدر|Source
dykTitle|הידעת?|هل تعلم؟|Did you know?
editProfileBtn|עריכת פרופיל|تعديل الملف|Edit profile
enterTool|כניסה לכלי|افتح الأداة|Open tool
errFillRequired|נא למלא את השדות הנדרשים|املأ الحقول المطلوبة|Fill required fields
errInvalidCreds|פרטי הכניסה שגויים או שהשרת אינו זמין|بيانات الدخول غير صحيحة أو الخادم غير متاح|Invalid credentials or server unavailable
errPasswordMismatch|הסיסמאות אינן זהות|كلمتا المرور غير متطابقتين|Passwords do not match
errPasswordShort|לפחות 8 תווים|ثمانية أحرف على الأقل|At least 8 characters
errSelectExternal|בחרו מסלול|اختر مساراً|Choose a track
errUserExists|החשבון כבר קיים|الحساب موجود|Account already exists
explainAnswerTitle|תשובה|الإجابة|Answer
explainAskPlaceholder|הקלידו שאלה|اكتب سؤالاً|Type a question
explainBtnExamples|דוגמאות|أمثلة|Examples
explainBtnExplain|הסבר|شرح|Explain
explainBtnQuiz|מבחן תרגול|اختبار تدريبي|Practice quiz
explainBtnSummary|סיכום|تلخيص|Summarize
explainExternalNote|דורש שירות AI מחובר|يتطلب خدمة ذكاء اصطناعي متصلة|Requires a connected AI service
explainTitle|הסבר ותרגול|شرح وتدريب|Explain & practice
explainUploadHint|בחרו קובצי לימוד|اختر ملفات الدراسة|Choose study files
explainUploadTitle|העלאת קבצים|رفع ملفات|Upload files
extAmir|אמיר / אמירנט|أمير / أميرنت|AMIR / AMIRNET
extOther|אחר|أخرى|Other
extPsycho|פסיכומטרי|بسيخومتري|Psychometric
extYael|יע״ל / יעלנט|ياعيل / ياعيلنت|YAEL / YAELNET
feat_achievements_desc|עקבו אחר ההתקדמות|تابع تقدمك|Track your progress
feat_achievements_title|הישגים|إنجازات|Achievements
feat_ai_desc|עזרה בלמידה|مساعدة في الدراسة|Study assistance
feat_ai_title|עוזר AI|مساعد ذكي|AI assistant
feat_balance_desc|ארגנו את מערכת השעות והמבחנים|نظّم جدولك وامتحاناتك|Organize classes and exams
feat_balance_title|איזון וניהול זמן|توازن وإدارة الوقت|Balance & schedule
feat_explain_desc|הבינו ותרגלו חומר לימוד|افهم وتدرّب|Understand and practice
feat_explain_title|הסבר ותרגול|شرح وتدريب|Explain & practice
feat_match_desc|מצאו שותפים ללמידה|ابحث عن شركاء دراسة|Find study partners
feat_match_title|למידה משותפת|دراسة مشتركة|Study together
feat_rescue_desc|תכננו את הלמידה למבחן|خطط للدراسة للامتحان|Plan for exams
feat_rescue_title|תוכנית למידה|خطة دراسة|Study rescue
feat_run_desc|תרגלו תוך כדי משחק|تدرّب باللعب|Practice through play
feat_run_title|משחק למידה|لعبة تعليمية|Study Run
feat_timer_desc|מחזורי ריכוז ומנוחה|دورات تركيز واستراحة|Focus and break cycles
feat_timer_title|לומדים יחד|ادرس معي|Study with me
haveAccount|כבר יש חשבון?|لديك حساب؟|Already have an account?
heroBadge|מרחב הלמידה שלך|مساحتك الدراسية|Your study space
heroSubtitle|ארגנו זמן, תרגלו והתקדמו בקצב שלכם|نظّم وقتك وتدرّب وتقدّم|Organize, practice and progress
heroTitle|לומדים חכם עם StudiFlow|ادرس بذكاء مع StudiFlow|Study smarter with StudiFlow
landingFeaturesSub|כל מה שצריך למסע הלימודים|كل ما تحتاجه في رحلتك الدراسية|Everything for your study journey
landingFeaturesTitle|כלי הלמידה|أدوات الدراسة|Study tools
lblChooseAvatar|בחירת דמות|اختر شخصية|Choose avatar
lblConfirmPassword|אימות סיסמה|تأكيد كلمة المرور|Confirm password
lblEmail|דוא״ל|البريد الإلكتروني|Email
lblExternalTracks|מסלולי לימוד|مسارات الدراسة|Study tracks
lblField|תחום לימוד|التخصص|Field of study
lblFullName|שם מלא|الاسم الكامل|Full name
lblGrade|כיתה|الصف|Grade
lblInstitution|מוסד לימודים|المؤسسة التعليمية|Institution
lblNewPassword|סיסמה חדשה|كلمة مرور جديدة|New password
lblPassword|סיסמה|كلمة المرور|Password
lblResetCode|קוד איפוס|رمز الاستعادة|Reset code
lblShowPass|הצג סיסמה|أظهر كلمة المرور|Show password
lblStudyStage|שלב לימודים|المرحلة الدراسية|Study stage
lblUsername|שם משתמש|اسم المستخدم|Username
navBalance|איזון וניהול זמן|توازن وإدارة الوقت|Balance & schedule
navExplain|הסבר ותרגול|شرح وتدريب|Explain & practice
navHome|דף הבית|الرئيسية|Dashboard
navMatch|למידה משותפת|دراسة مشتركة|Study together
navMoney|ניהול תקציב|إدارة الميزانية|Student money
navRescue|תוכנית למידה|خطة دراسة|Study rescue
navStudyRun|משחק למידה|لعبة الدراسة|Study Run
navTimer|לומדים יחד|ادرس معي|Study with me
noAccountYet|אין חשבון?|ليس لديك حساب؟|No account?
noUpcomingExam|אין מבחן קרוב|لا امتحان قريب|No upcoming exam
phExtOther|מסלול אחר|مسار آخر|Other track
phField|בחרו או הקלידו תחום|اختر أو اكتب التخصص|Choose or type field
phInstitution|בחרו או הקלידו מוסד|اختر أو اكتب المؤسسة|Choose or type institution
profileSavedToast|הפרופיל נשמר|تم حفظ الملف|Profile saved
resetSuccess|הסיסמה עודכנה|تم تحديث كلمة المرور|Password updated
saveProfileBtn|שמירה|حفظ|Save
srAddFiles|הוסף קבצים|أضف ملفات|Add files
srNoFiles|אין קבצים|لا ملفات|No files
stageHighSchool|תיכון|ثانوية|High school
stagePost12|אחרי תיכון|بعد الثانوية|Post-secondary
stageUniversity|אוניברסיטה או מכללה|جامعة أو كلية|University or college
statBestScore|שיא|أفضل نتيجة|Best score
statGames|משחקים|ألعاب|Games
statRewards|פרסים|مكافآت|Rewards
statStudyHours|שעות לימוד|ساعات دراسة|Study hours
swBannerSub|זמן ללמידה ולמנוחה|وقت للدراسة والاستراحة|Time to study and rest
swBannerTag|זמן ריכוז|وقت التركيز|Focus time
swPause|השהיה|إيقاف مؤقت|Pause
swPhaseDone|הסתיים|انتهت|Done
swPhaseRest|מנוחה|استراحة|Break
swPhaseStudy|למידה|دراسة|Study
swResetHint|איפוס הסשן הנוכחי|إعادة الجلسة الحالية|Reset current session
swResetSession|איפוס|إعادة ضبط|Reset
swRestMins|דקות מנוחה|دقائق استراحة|Break minutes
swResume|המשך|استمرار|Resume
swRewardSubtitle|פרסים על ההתקדמות|مكافآت على التقدم|Rewards for progress
swRewardTitleAcademic|הישגים אקדמיים|إنجازات أكاديمية|Academic rewards
swRewardTitleFlowers|שקית הפרחים|كيس الورود|Flower bag
swRewardTitleGalaxy|הגלקסיה שלי|مجرّتي|My galaxy
swSessionCycles|מחזורים|دورات|Cycles
swSessionLearned|למדתי|درست|Studied
swSessionRested|נחתי|استرحت|Rested
swSetupTitle|הגדרת זמן|إعداد الوقت|Timer setup
swSoundActiveBreak|צליל פעיל|الصوت مفعّل|Sound active
swSoundMute|שקט|صامت|Mute
swSoundRain|גשם|مطر|Rain
swSoundStandby|בהמתנה|انتظار|Standby
swSoundWind|רוח|رياح|Wind
swSoundsNote|צלילים בזמן המנוחה|أصوات أثناء الاستراحة|Sounds during breaks
swSoundsTitle|צלילי מנוחה|أصوات الاستراحة|Break sounds
swStart|התחלה|ابدأ|Start
swStudyMins|דקות לימוד|دقائق دراسة|Study minutes
swToNextReward|לפרס הבא|للمكافأة التالية|Until next reward
swTotalAccumulated|סה״כ מצטבר|المجموع التراكمي|Total accumulated
swTotalHours|שעות|ساعات|Hours
swTotalMins|דקות|دقائق|Minutes
swVolume|עוצמת קול|مستوى الصوت|Volume
themeAcademic|אקדמי|أكاديمي|Academic
themeFlowers|פרחים|ورود|Flowers
themeGalaxy|גלקסיה|فضاء|Galaxy
toExamBoard|ללוח המבחנים|جدول الامتحانات|Exam schedule
toolsHeading|כלים|أدوات|Tools
toolsSub|בחרו כלי ללמידה|اختر أداة للدراسة|Choose a study tool
upcomingExamTitle|המבחן הבא|الامتحان القادم|Next exam
welcomeHello|שלום|مرحباً|Hello
`.trim().split('\n');
const dict=Object.fromEntries(entries.map(row=>{const [key,he,ar,en]=row.split('|');return [key,{he,ar,en}]}));
let lang='he';
const q={he:'כל צעד קטן נחשב!',ar:'كل خطوة صغيرة مهمة!',en:'Every little step counts!'};
const quotes=Object.fromEntries(Object.keys(q).map(k=>[k,{general:[q[k]],welcomeBack:[q[k]],afterMistake:[q[k]],hourComplete:[q[k]]}]));
window.StudiFlowI18n={t:key=>dict[key]?.[lang]||dict[key]?.en||key,applyDocumentLanguage(value){lang=['he','ar','en'].includes(value)?value:'he';document.documentElement.lang=lang;document.documentElement.dir=lang==='en'?'ltr':'rtl';return lang},MOTIVATION_QUOTES:quotes,DID_YOU_KNOW_FACTS:[{id:'practice',category:{he:'למידה',ar:'دراسة',en:'Learning'},text:{he:'תרגול שליפה מהזיכרון מסייע ללמידה.',ar:'التدرّب على استرجاع المعلومات يساعد في التعلّم.',en:'Retrieval practice supports learning.'},source:'Dunlosky et al. (2013)',icon3d:'book'},{id:'spacing',category:{he:'זיכרון',ar:'الذاكرة',en:'Memory'},text:{he:'חלוקת החזרות לאורך ימים עדיפה בדרך כלל על דחיסתן למפגש אחד.',ar:'توزيع المراجعة على أيام يفيد الذاكرة عادةً أكثر من جلسة مكثفة واحدة.',en:'Spacing review across days generally improves retention compared with cramming.'},source:'Cepeda et al. (2006)',icon3d:'book'},{id:'testing',category:{he:'קוגניציה',ar:'الإدراك',en:'Cognition'},text:{he:'מבחן תרגול יכול לחזק את הזיכרון גם כאשר אין ציון.',ar:'الاختبار التدريبي قد يقوي الذاكرة حتى دون علامة.',en:'Practice testing can strengthen memory even without a grade.'},source:'Roediger & Karpicke (2006)',icon3d:'book'},{id:'interleave',category:{he:'למידה',ar:'التعلم',en:'Learning'},text:{he:'ערבוב סוגי תרגילים יכול לעזור לזהות איזו שיטה מתאימה לכל בעיה.',ar:'مزج أنواع التمارين يساعد على اختيار الطريقة المناسبة لكل مسألة.',en:'Interleaving problem types can help learners identify which strategy applies.'},source:'Dunlosky et al. (2013)',icon3d:'book'}]};
})();

