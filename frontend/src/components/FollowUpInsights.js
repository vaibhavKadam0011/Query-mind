import React, { useState } from 'react';

const FollowUpInsights = ({ onAsk, loading }) => {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  const ask = async (text) => {
    const prompt = text || question;
    if (!prompt.trim()) return;
    setQuestion(prompt);
    const response = await onAsk(prompt);
    if (response) setAnswer(response);
  };

  const suggestions = [
    'Summarize this result',
    'Make this a chart',
    'Why is this high?',
    'Compare with last month'
  ];

  return (
    <div className="card follow-up">
      <span className="step-label">AI follow-up</span>
      <h2>Ask about these results</h2>
      <div className="follow-up-suggestions">
        {suggestions.map((item) => (
          <button key={item} type="button" onClick={() => ask(item)} disabled={loading}>
            {item}
          </button>
        ))}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          ask();
        }}
      >
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a follow-up about the returned rows"
        />
        <button className="btn btn-primary" disabled={loading || !question.trim()}>
          {loading ? 'Thinking…' : 'Ask'}
        </button>
      </form>
      {answer && <p className="follow-up-answer">{answer}</p>}
    </div>
  );
};

export default FollowUpInsights;
