import React from 'react';
import { Customer } from '../types';
import { toBengaliNum, toEnglishNum } from '../utils/bengali';

interface DateFilterModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  availableDates: number[];
  customers: Customer[];
}

export const DateFilterModal: React.FC<DateFilterModalProps> = ({
  isOpen,
  onClose,
  selectedDate,
  onSelectDate,
  availableDates,
  customers,
}) => {
  if (!isOpen) return null;

  const countForDate = (day: number): number => {
    return customers.filter(
      (c) => toEnglishNum(String(c.dueDate || '')).trim() === String(day)
    ).length;
  };

  return (
    <div className="md3-overlay" onClick={onClose}>
      <div
        className="md3-sheet"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '480px' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="date-picker-sheet-title"
      >
        <div className="md3-drag-handle" />

        {/* Sheet Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '14px',
                backgroundColor: 'var(--md-sys-color-primary-container)',
                color: 'var(--md-sys-color-on-primary-container)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                <rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <div>
              <h3
                id="date-picker-sheet-title"
                style={{
                  margin: 0,
                  fontSize: '18.5px',
                  fontWeight: 800,
                  color: 'var(--md-sys-color-on-surface)',
                }}
              >
                বিলের শেষ তারিখ খুঁজুন
              </h3>
              <p
                style={{
                  margin: '2px 0 0',
                  fontSize: '12.5px',
                  color: 'var(--md-sys-color-on-surface-variant)',
                }}
              >
                যেকোনো তারিখে ট্যাপ করে গ্রাহক তালিকা ফিল্টার করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            className="md3-icon-btn"
            style={{ width: '38px', height: '38px' }}
            onClick={onClose}
            aria-label="বন্ধ করুন"
          >
            ✕
          </button>
        </div>

        {/* "All Dates" Primary Option Tile */}
        <button
          type="button"
          onClick={() => {
            onSelectDate('All');
            onClose();
          }}
          style={{
            width: '100%',
            padding: '14px 18px',
            borderRadius: '20px',
            border:
              selectedDate === 'All'
                ? '2px solid var(--md-sys-color-primary)'
                : '1.5px solid var(--md-sys-color-outline-variant)',
            backgroundColor:
              selectedDate === 'All'
                ? 'var(--md-sys-color-primary-container)'
                : 'var(--md-sys-color-surface-container-high)',
            color:
              selectedDate === 'All'
                ? 'var(--md-sys-color-on-primary-container)'
                : 'var(--md-sys-color-on-surface)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            marginBottom: '14px',
            transition: 'all 0.16s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '18px' }}>{selectedDate === 'All' ? '✓' : '🗓️'}</span>
            <span style={{ fontSize: '15.5px', fontWeight: 800 }}>সব তারিখ দেখুন</span>
          </div>
          <span
            style={{
              fontSize: '12.5px',
              fontWeight: 700,
              padding: '4px 12px',
              borderRadius: '999px',
              backgroundColor:
                selectedDate === 'All'
                  ? 'var(--md-sys-color-primary)'
                  : 'var(--md-sys-color-surface-container)',
              color:
                selectedDate === 'All'
                  ? 'var(--md-sys-color-on-primary)'
                  : 'var(--md-sys-color-on-surface-variant)',
            }}
          >
            {toBengaliNum(customers.length)} জন
          </span>
        </button>

        {/* Modern Material You Calendar Date Grid */}
        {availableDates.length === 0 ? (
          <div
            style={{
              padding: '24px 16px',
              textAlign: 'center',
              fontSize: '14px',
              color: 'var(--md-sys-color-on-surface-variant)',
              backgroundColor: 'var(--md-sys-color-surface-dim)',
              borderRadius: '18px',
            }}
          >
            এখনো কোনো গ্রাহকের বিলের তারিখ যুক্ত করা হয়নি।
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '10px',
              maxHeight: '46vh',
              overflowY: 'auto',
              paddingBottom: '4px',
            }}
          >
            {availableDates.map((d) => {
              const isSelected = selectedDate === String(d);
              const count = countForDate(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    onSelectDate(String(d));
                    onClose();
                  }}
                  style={{
                    padding: '14px 10px',
                    borderRadius: '20px',
                    border: isSelected
                      ? '2px solid var(--md-sys-color-primary)'
                      : '1.5px solid var(--md-sys-color-outline-variant)',
                    backgroundColor: isSelected
                      ? 'var(--md-sys-color-primary-container)'
                      : 'var(--md-sys-color-surface)',
                    color: isSelected
                      ? 'var(--md-sys-color-on-primary-container)'
                      : 'var(--md-sys-color-on-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '4px',
                    cursor: 'pointer',
                    transition: 'all 0.16s ease',
                  }}
                >
                  <span style={{ fontSize: '18px', fontWeight: 800 }} className="tabular">
                    {toBengaliNum(d)} তারিখ
                  </span>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      color: isSelected
                        ? 'var(--md-sys-color-primary)'
                        : 'var(--md-sys-color-on-surface-variant)',
                    }}
                  >
                    {toBengaliNum(count)} জন গ্রাহক
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
