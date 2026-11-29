import React, { useState, useRef } from 'react';
import { Customer } from '../types';
import {
  toBengaliNum,
  isCustomerPaidThisMonth,
  getCountdownStatus,
} from '../utils/bengali';

interface CustomerCardProps {
  customer: Customer;
  index: number;
  onSelect: (customer: Customer) => void;
  onCopyText: (text: string, label: string) => void;
}

export const CustomerCard: React.FC<CustomerCardProps> = ({
  customer,
  index,
  onSelect,
  onCopyText,
}) => {
  const isPaid = isCustomerPaidThisMonth(customer);
  const countdown = getCountdownStatus(customer.dueDate, isPaid);

  const [copiedMobile, setCopiedMobile] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);

  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleCopyMobile = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyText(customer.mobile, 'মোবাইল নম্বর');
    setCopiedMobile(true);
    setTimeout(() => setCopiedMobile(false), 1500);
  };

  const handleCopySms = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCopyText(customer.sms, 'SMS একাউন্ট / মিটার নং');
    setCopiedSms(true);
    setTimeout(() => setCopiedSms(false), 1500);
  };

  const startPress = () => {
    pressTimerRef.current = setTimeout(() => {
      onSelect(customer);
    }, 500);
  };

  const cancelPress = () => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  return (
    <div
      className="md3-card md3-card-interactive"
      style={{
        borderColor: isPaid ? 'rgba(4, 120, 87, 0.32)' : 'var(--md-sys-color-outline-variant)',
      }}
      onClick={() => onSelect(customer)}
      onMouseDown={startPress}
      onMouseUp={cancelPress}
      onMouseLeave={cancelPress}
      onTouchStart={startPress}
      onTouchEnd={cancelPress}
      onTouchMove={cancelPress}
    >
      {/* Header: Large Serial Badge, Bold Name & Status Pill */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '13px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '16px',
              fontWeight: 800,
              backgroundColor: isPaid
                ? 'var(--md-sys-color-success-container)'
                : 'var(--md-sys-color-primary-container)',
              color: isPaid
                ? 'var(--md-sys-color-success)'
                : 'var(--md-sys-color-on-primary-container)',
              flexShrink: 0,
            }}
            className="tabular"
          >
            {isPaid ? '✓' : toBengaliNum(index + 1)}
          </div>
          <div
            style={{
              fontSize: '19px',
              fontWeight: 800,
              color: 'var(--md-sys-color-on-surface)',
              lineHeight: 1.3,
            }}
            className="truncate"
          >
            {customer.name}
          </div>
        </div>

        {/* Status Pill */}
        <span
          style={{
            fontSize: '13px',
            fontWeight: 800,
            padding: '6px 14px',
            borderRadius: '9999px',
            backgroundColor: isPaid
              ? 'var(--md-sys-color-success-container)'
              : 'var(--md-sys-color-warning-container)',
            color: isPaid
              ? 'var(--md-sys-color-success)'
              : 'var(--md-sys-color-warning)',
            flexShrink: 0,
          }}
        >
          {isPaid ? 'পরিশোধিত' : 'বকেয়া'}
        </span>
      </div>

      {/* Details (Father, Mother, Address) */}
      <div
        style={{
          fontSize: '14.5px',
          color: 'var(--md-sys-color-on-surface-variant)',
          backgroundColor: 'var(--md-sys-color-surface-dim)',
          padding: '12px 16px',
          borderRadius: '18px',
          marginBottom: '12px',
          lineHeight: 1.65,
        }}
      >
        <div style={{ display: 'flex', gap: '8px' }}>
          <strong style={{ color: 'var(--md-sys-color-on-surface)', minWidth: '50px' }}>পিতা:</strong>
          <span>{customer.father || '-'}</span>
        </div>
        {customer.mother && (
          <div style={{ display: 'flex', gap: '8px' }}>
            <strong style={{ color: 'var(--md-sys-color-on-surface)', minWidth: '50px' }}>মাতা:</strong>
            <span>{customer.mother}</span>
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px' }}>
          <strong style={{ color: 'var(--md-sys-color-on-surface)', minWidth: '50px' }}>ঠিকানা:</strong>
          <span>{customer.address || '-'}</span>
        </div>
      </div>

      {/* Material You Due Countdown / Paid Pill Banner */}
      {countdown && (
        <div
          style={{
            padding: '10px 16px',
            borderRadius: '16px',
            fontSize: '14px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '12px',
            backgroundColor:
              countdown.type === 'paid'
                ? 'var(--md-sys-color-success-container)'
                : countdown.type === 'over'
                ? 'var(--md-sys-color-error-container)'
                : countdown.type === 'warning'
                ? 'var(--md-sys-color-warning-container)'
                : 'var(--md-sys-color-primary-container)',
            color:
              countdown.type === 'paid'
                ? 'var(--md-sys-color-on-success-container)'
                : countdown.type === 'over'
                ? 'var(--md-sys-color-error)'
                : countdown.type === 'warning'
                ? 'var(--md-sys-color-warning)'
                : 'var(--md-sys-color-on-primary-container)',
          }}
        >
          <span style={{ fontSize: '16px' }}>
            {countdown.type === 'paid' && '✓'}
            {countdown.type === 'over' && '⚠️'}
            {countdown.type === 'warning' && '⏳'}
            {countdown.type === 'safe' && '🗓️'}
          </span>
          <span>{countdown.message}</span>
        </div>
      )}

      {/* Large Material You 1-Tap Copy Tiles */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {/* Mobile Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 14px',
            borderRadius: '18px',
            backgroundColor: 'var(--md-sys-color-surface-container-high)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)', fontWeight: 700 }}>
              মোবাইল নম্বর
            </div>
            <div style={{ fontSize: '16.5px', fontWeight: 800, color: 'var(--md-sys-color-on-surface)', marginTop: '1px' }} className="tabular truncate">
              {customer.mobile || 'দেওয়া নেই'}
            </div>
          </div>
          <button
            type="button"
            className="md3-icon-btn"
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '14px',
              backgroundColor: 'var(--md-sys-color-surface-container)',
            }}
            onClick={handleCopyMobile}
            title="মোবাইল নম্বর কপি করুন"
          >
            {copiedMobile ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--md-sys-color-success)" strokeWidth="2.6">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            )}
          </button>
        </div>

        {/* SMS / Meter Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '11px 14px',
            borderRadius: '18px',
            backgroundColor: 'var(--md-sys-color-surface-container-high)',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '12px', color: 'var(--md-sys-color-on-surface-variant)', fontWeight: 700 }}>
              SMS অ্যাকাউন্ট / মিটার (১৩ ডিজিট)
            </div>
            <div style={{ fontSize: '16.5px', fontWeight: 800, color: 'var(--md-sys-color-on-surface)', marginTop: '1px' }} className="tabular truncate">
              {customer.sms}
            </div>
          </div>
          <button
            type="button"
            className="md3-icon-btn"
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '14px',
              backgroundColor: 'var(--md-sys-color-surface-container)',
            }}
            onClick={handleCopySms}
            title="SMS অ্যাকাউন্ট কপি করুন"
          >
            {copiedSms ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--md-sys-color-success)" strokeWidth="2.6">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : (
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
