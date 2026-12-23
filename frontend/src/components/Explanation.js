import React from 'react';

const Explanation = ({ text }) => {
  return (
    <div className="card explanation">
      <span className="step-label">AI summary</span>
      <h2>What this means</h2>
      <p>{text}</p>
    </div>
  );
};

export default Explanation;
