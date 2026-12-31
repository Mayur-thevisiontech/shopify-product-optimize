import React from 'react';
import { IconAlertTriangle, IconCheckCircle, IconXCircle } from './Icons.jsx';
import { normalizeStatus, statusCssClass } from '../utils/seoRules.js';

const LABELS = {
  pass: 'Pass',
  warning: 'Warn',
  fail: 'Fail',
};

export function StatusBadge({ status, label, hideIcon = false }) {
  const norm = normalizeStatus(status);
  const cssClass = statusCssClass(norm);
  const text = label || LABELS[norm] || norm;

  return (
    <span className={`status-badge ${cssClass}`}>
      {!hideIcon && norm === 'pass' && <IconCheckCircle size={12} />}
      {!hideIcon && norm === 'warning' && <IconAlertTriangle size={12} />}
      {!hideIcon && norm === 'fail' && <IconXCircle size={12} />}
      <span>{text}</span>
    </span>
  );
}
