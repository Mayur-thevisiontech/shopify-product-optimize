import React from 'react';
import { IconCheckCircle } from './Icons.jsx';

export function Toast({ message }) {
  if (!message) return null;
  return (
    <div className="toast" role="status" aria-live="polite">
      <IconCheckCircle size={15} />
      <span>{message}</span>
    </div>
  );
}
