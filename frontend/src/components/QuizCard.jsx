import { useState } from 'react';
import { IconCheck, IconClose, IconQuiz } from './Icons';

const LETTER = 'ABCDEFGH';

function stripPrefix(text) {
  return String(text || '').replace(/^[A-Ha-h][.、．)）]\s*/, '');
}

function isOpenQuiz(quiz) {
  return quiz.kind === 'open' || !(quiz.options || []).length;
}

function choiceText(quiz, index) {
  const opt = (quiz.options || [])[index] || '';
  return `我选${LETTER[index]}：${stripPrefix(opt)}`;
}

// 互动答题卡：一道题时是单卡；同一轮推送多道题时合并成一组（逐题作答、一次性提交）
export default function QuizCard({
  quiz,
  quizzes,
  locked = false,
  chosen = '',
  correct = null,
  answer = '',
  disabled = false,
  onSubmit,
  onRetry,
  // 练习页不换题（换题会丢进度），也不走模型判题，文案与按钮需可配
  hideRetry = false,
  note = '提交后由模型判题，答案不下发前端',
}) {
  // quizzes 优先（一组多题）；只有 quiz 时按单题处理，兼容旧消息与练习页
  const items = (quizzes && quizzes.length ? quizzes : quiz ? [quiz] : []).filter(Boolean);
  const single = items.length <= 1;
  const [picks, setPicks] = useState({});
  const [texts, setTexts] = useState({});

  // 已提交的结果：多题时各题自带 chosen/correct/answer（历史消息由后端回填），
  // 单题时用父组件传下来的字段
  function resultOf(item, i) {
    if (item.correct !== undefined || item.chosen || item.answer) {
      return {
        chosen: item.chosen || '',
        correct: item.correct === undefined ? null : item.correct,
        answer: item.answer || '',
      };
    }
    if (single) return { chosen, correct, answer };
    return { chosen: '', correct: null, answer: '' };
  }

  const answered = items.filter((q, i) => {
    if (locked) return true;
    return isOpenQuiz(q) ? Boolean((texts[i] || '').trim()) : picks[i] !== undefined;
  }).length;
  const canSubmit = items.length > 0 && answered === items.length;

  const judgedList = items.map((q, i) => resultOf(q, i));
  const judgedCount = judgedList.filter((r) => r.correct !== null && r.correct !== undefined).length;
  const rightCount = judgedList.filter((r) => r.correct === true).length;

  function submitAll() {
    if (locked || disabled || !canSubmit) return;
    const answers = items.map((q, i) => {
      const open = isOpenQuiz(q);
      const text = (texts[i] || '').trim();
      return {
        index: i,
        quiz_id: q.quiz_id || '',
        kind: open ? 'open' : 'choice',
        chosen: open ? text : LETTER[picks[i]],
        text: open ? `我的回答：${text}` : choiceText(q, picks[i]),
      };
    });

    if (single) {
      const a = answers[0];
      onSubmit(a.text, { answers, chosen: a.chosen });
      return;
    }

    const lines = answers.map((a, i) => {
      const q = items[i];
      const label = isOpenQuiz(q) ? '问答' : '单选';
      return `${i + 1}. （${label}）${a.text}`;
    });
    onSubmit(
      `我完成这组题（共 ${items.length} 题）：\n${lines.join('\n')}\n请逐题判对错并讲解。`,
      { answers, chosen: answers[0]?.chosen || '' }
    );
  }

  function headFor(item, i, r) {
    const judged = locked && r.correct !== null && r.correct !== undefined;
    const open = isOpenQuiz(item);
    const prefix = single ? '' : `第 ${i + 1} 题 · `;
    const icon = judged ? (
      r.correct ? (
        <IconCheck />
      ) : (
        <IconClose />
      )
    ) : (
      <IconQuiz size={12} />
    );
    let text;
    if (judged) {
      text = `${prefix}${r.correct ? '回答正确' : '本题未答对'}${r.answer ? ` · 正确答案 ${r.answer}` : ''}`;
    } else if (locked) {
      text = `${prefix}已提交 · 等待讲解`;
    } else {
      text = `${prefix}${open ? '随堂问答' : `单选题${item.subject ? ` · ${item.subject}` : ''}`}`;
    }
    return (
      <div className={`qh${judged ? (r.correct ? ' ok' : ' bad') : ''}`}>
        {icon}
        {text}
        <span style={{ flex: 1 }} />
        <span className="qsrc">
          {locked
            ? '已作答，题卡锁定'
            : item.source === 'question_bank'
            ? '来源：医学考试题库'
            : '来源：按知识点自拟'}
        </span>
      </div>
    );
  }

  return (
    <div className={`quiz${single ? '' : ' deck'}`}>
      {!single && (
        <div className="qh">
          <IconQuiz size={12} />
          随堂练习 · 共 {items.length} 题
          <span style={{ flex: 1 }} />
          <span className="qsrc">
            {locked
              ? judgedCount
                ? `答对 ${rightCount} / ${items.length} 题`
                : `已提交 ${items.length} 题`
              : `已答 ${answered} / ${items.length}`}
          </span>
        </div>
      )}

      {items.map((item, i) => {
        const r = resultOf(item, i);
        const open = isOpenQuiz(item);
        const judged = locked && r.correct !== null && r.correct !== undefined;
        const pickedLetter = r.chosen || (picks[i] !== undefined ? LETTER[picks[i]] : '');
        return (
          <div key={item.quiz_id || i} className={single ? '' : 'qitem'}>
            {headFor(item, i, r)}

            <div className="qb">
              <div className="stem">{item.stem}</div>

              {open ? (
                locked ? (
                  <div className="explain" style={{ marginTop: 0 }}>
                    你的作答：{r.chosen || texts[i] || '—'}
                  </div>
                ) : (
                  <textarea
                    className="quiz-answer"
                    rows={single ? 3 : 2}
                    placeholder="写下你的答案…"
                    value={texts[i] || ''}
                    disabled={disabled}
                    onChange={(e) => setTexts((prev) => ({ ...prev, [i]: e.target.value }))}
                  />
                )
              ) : (
                (item.options || []).map((opt, oi) => {
                  const letter = LETTER[oi];
                  const isRight = judged && r.answer === letter;
                  const isWrongPick = judged && !r.correct && pickedLetter === letter;
                  const cls = [
                    'opt',
                    !locked && picks[i] === oi ? 'sel' : '',
                    isRight ? 'right' : '',
                    isWrongPick ? 'wrong' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <button
                      key={oi}
                      className={cls}
                      disabled={locked || disabled}
                      onClick={() => setPicks((prev) => ({ ...prev, [i]: oi }))}
                    >
                      <span className="k">{letter}</span>
                      <span>{stripPrefix(opt)}</span>
                      {isRight && <span className="mark">正确答案</span>}
                      {isWrongPick && <span className="mark">你选了这项</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        );
      })}

      {!locked && (
        <div className="qf">
          <button
            className="btn-primary"
            style={{ height: 32 }}
            disabled={!canSubmit || disabled}
            onClick={submitAll}
          >
            {single ? '提交答案' : `提交全部答案${canSubmit ? '' : `（还差 ${items.length - answered} 题）`}`}
          </button>
          {single && !hideRetry && (
            <button className="btn-line" style={{ height: 32 }} disabled={disabled} onClick={onRetry}>
              换一题
            </button>
          )}
          <span className="note">{note}</span>
        </div>
      )}
    </div>
  );
}
