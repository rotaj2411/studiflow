(() => {
  'use strict';
  const previous = renderContent;
  let boardHadSpeech = false;
  const tr = (he, ar, en) => ({ he, ar, en })[uiState.language] || he;
  renderContent = function () {
    if (boardHadSpeech) {
      window.speechSynthesis?.cancel();
      boardHadSpeech = false;
    }
    previous();
    if (uiState.currentTab !== 'explain-it') return;
    const root = document.getElementById('app-content');
    if (!root) return;
    showBoard(root);
  };

  function showBoard(root) {
    const dialog = document.createElement('section');
    dialog.dir = uiState.language === 'en' ? 'ltr' : 'rtl';
    dialog.className = 'sf-board';
    const title = tr('לוח חכם', 'السبّورة الذكية', 'Smart whiteboard');
    dialog.setAttribute('aria-label', title);
    const labels = {
      question: tr('שאלה ללוח', 'سؤال للسبّورة', 'Question for the board'),
      note: tr('טקסט ללוח', 'نص للسبّورة', 'Board text'),
      voice: tr('הקראה', 'اقرأ بصوت', 'Read aloud')
    };
    dialog.innerHTML = `<style>
      .sf-board{box-sizing:border-box;width:100%;margin-top:2rem;padding:clamp(.75rem,2vw,1.5rem);border:1px solid var(--accent-main,#456b55);border-radius:1rem;background:var(--surface-card,#fff);color:#182820}
      .sf-board h2{font-size:1.5rem;font-weight:700;margin:0 0 .75rem}
      .sf-board form,.sf-board nav{display:flex;gap:.5rem;flex-wrap:wrap;margin:.6rem 0}
      .sf-board input,.sf-board textarea{flex:1 1 14rem;min-width:0;border:1px solid #829388;border-radius:.4rem;padding:.4rem;background:#fff;color:#182820}
      .sf-board svg{display:block;width:100%;height:clamp(340px,60vh,660px);height:clamp(340px,60svh,660px);touch-action:none;border:1px solid #829388;border-radius:.5rem;background:#fff;color:#182820}
      .sf-board output{display:block;white-space:pre-wrap;min-height:2em}
    </style>
    <h2>${title}</h2>
    <form data-form="ask">
      <textarea name="question" aria-label="${labels.question}" placeholder="${labels.question}" maxlength="4000"></textarea>
      <input name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" aria-label="${tr('העלאת תרגיל','رفع تمرين','Upload an exercise')}">
      <button class="sf-btn">${tr('הסבר','اشرح','Explain')}</button>
    </form>
    <output aria-live="polite"></output>
    <svg viewBox="0 0 800 400" role="img" aria-label="${tr('לוח ציור','لوحة الرسم','Drawing board')}"><g data-layer="lesson"></g><g data-layer="notes"></g></svg>
    <nav>
      <button type="button" class="sf-btn" data-action="prev">‹ ${tr('הקודם','السابق','Previous')}</button>
      <button type="button" class="sf-btn" data-action="next">${tr('הבא','التالي','Next')} ›</button>
      <button type="button" class="sf-btn" data-action="voice">${labels.voice}</button>
      <button type="button" class="sf-btn" data-action="undo">${tr('ביטול ציור','تراجع عن الملاحظة','Undo note')}</button>
    </nav>
    <form data-form="note"><input name="note" aria-label="${labels.note}" placeholder="${labels.note}" maxlength="150" required><button class="sf-btn">${tr('הוספה','أضف النص','Add text')}</button></form>`;
    const svg = dialog.querySelector('svg');
    const status = dialog.querySelector('output');
    const lesson = svg.querySelector('[data-layer=lesson]');
    const notes = svg.querySelector('[data-layer=notes]');
    const ask = dialog.querySelector('[data-form=ask]');
    let steps = [], position = 0, activeStroke, pointer, previousQuestion = '';
    const button = action => dialog.querySelector('[data-action=' + action + ']');
    const element = (tag, attrs, value) => {
      const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, attr] of Object.entries(attrs)) node.setAttribute(key, attr);
      if (value) node.textContent = value;
      return node;
    };
    const validPoint = p => Array.isArray(p) && p.length === 2 &&
      p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 800 && p[1] >= 0 && p[1] <= 400;
    const polyline = points => element('polyline', {
      points: points.map(p => p.join(',')).join(' '),
      fill: 'none', stroke: 'currentColor', 'stroke-width': 3,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    });
    const label = (x, y, text) => element('text', {
      x, y, fill: 'currentColor', 'font-size': 18, 'text-anchor': 'middle'
    }, text.slice(0, 150));
    function showStep() {
      window.speechSynthesis?.cancel();
      lesson.replaceChildren();
      const step = steps[position];
      status.textContent = step ? (position + 1) + ' / ' + steps.length + '\n' + step.explanation : '';
      button('prev').disabled = position <= 0;
      button('next').disabled = position >= steps.length - 1;
      button('voice').disabled = !step || !window.speechSynthesis;
      if (!step) return;
      for (const line of Array.isArray(step.lines) ? step.lines.slice(0, 35) : []) {
        if (Array.isArray(line) && line.length >= 2 && line.length <= 100 && line.every(validPoint)) {
          lesson.append(polyline(line));
        }
      }
      for (const item of Array.isArray(step.labels) ? step.labels.slice(0, 25) : []) {
        if (item && validPoint([item.x, item.y]) && typeof item.text === 'string') {
          lesson.append(label(item.x, item.y, item.text));
        }
      }
    }
    function point(event) {
      const transform = svg.getScreenCTM();
      if (!transform) return [0, 0];
      const p = svg.createSVGPoint();
      p.x = event.clientX;
      p.y = event.clientY;
      const xy = p.matrixTransform(transform.inverse());
      return [Math.round(xy.x), Math.round(xy.y)];
    }
    svg.addEventListener('pointerdown', event => {
      if (pointer !== undefined || event.button !== 0) return;
      svg.setPointerCapture(event.pointerId);
      pointer = event.pointerId;
      const start = point(event);
      activeStroke = polyline([start, [start[0] + 0.1, start[1]]]);
      notes.append(activeStroke);
    });
    svg.addEventListener('pointermove', event => {
      if (event.pointerId !== pointer || !activeStroke) return;
      const p = point(event);
      if (validPoint(p)) activeStroke.points.appendItem(Object.assign(svg.createSVGPoint(), { x: p[0], y: p[1] }));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      svg.addEventListener(type, event => {
        if (event.pointerId === pointer) {
          pointer = undefined;
          activeStroke = undefined;
        }
      });
    }
    button('prev').onclick = () => { position--; showStep(); };
    button('next').onclick = () => { position++; showStep(); };
    button('undo').onclick = () => notes.lastElementChild?.remove();
    button('voice').onclick = () => {
      window.speechSynthesis.cancel();
      const speech = new SpeechSynthesisUtterance(steps[position].explanation);
      speech.lang = ({ ar:'ar', he:'he-IL', en:'en' })[uiState.language] || 'he-IL';
      boardHadSpeech = true;
      window.speechSynthesis.speak(speech);
    };
    dialog.querySelector('[data-form=note]').onsubmit = event => {
      event.preventDefault();
      const input = event.target.elements.note;
      notes.append(label(400, 22 + (notes.querySelectorAll('text').length % 16) * 22, input.value));
      input.value = '';
    };
    ask.onsubmit = async event => {
      event.preventDefault();
      const submit = ask.querySelector('button');
      const question = ask.elements.question.value.trim();
      const file = ask.elements.file.files[0];
      if (!question && !file) {
        status.textContent = tr('כתבו שאלה או העלו תרגיל', 'اكتبي سؤال أو ارفعي تمرين', 'Enter a question or upload an exercise');
        return;
      }
      submit.disabled = true;
      status.textContent = tr('מכין הסבר…', 'عم بجهّز الشرح…', 'Preparing explanation…');
      try {
        const parsed = file ? await window.StudyRunApp.parseUploadedFile(file) : null;
        const currentStep = steps[position]?.explanation || '';
        const response = await window.StudiFlowAPI.aiExplain({
          language: uiState.language, json: true,
          parts: parsed?.inlineData ? [{ inlineData: parsed.inlineData }] : [],
          prompt: [
            'Tutor the student on an interactive whiteboard. Give 2–6 teaching steps.',
            'Return a JSON object with steps, each containing explanation (plain text for narration), lines (arrays of [x,y] point pairs), labels (objects with x, y, text).',
            'Coordinates are pixels on an 800 by 400 board with origin top left. Each step is a complete diagram for that step. Use meaningful diagrams or short spaced equation labels and accurate axis labels when appropriate.',
            previousQuestion ? 'Previous student question: ' + previousQuestion : '',
            currentStep ? 'Step currently shown: ' + currentStep : '',
            'Student question: ' + (question || 'Explain the uploaded exercise.'),
            parsed?.extractedText || ''
          ].join('\n')
        });
        const result = response.data?.steps;
        if (!Array.isArray(result) || !result.length ||
            !result.every(step => step && typeof step.explanation === 'string' && step.explanation.trim())) {
          throw new Error('INVALID_LESSON_RESPONSE');
        }
        steps = result.slice(0, 6);
        previousQuestion = question;
        position = 0;
        showStep();
      } catch (error) {
        status.textContent = tr('לא התקבל הסבר', 'ما وصل الشرح', 'Could not load explanation') + ' · ' + error.message;
      } finally {
        submit.disabled = false;
      }
    };
    root.append(dialog);
    showStep();
  }
})();
