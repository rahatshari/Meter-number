import React from 'react';
import { Customer } from '../types';
import { isCustomerPaidThisMonth } from '../utils/bengali';

interface ActionModalProps {
  customer: Customer | null;
  onClose: () => void;
  onTogglePayment: (customer: Customer) => void;
  onEdit: (customer: Customer) => void;
  onDelete: (customer: Customer) => void;
}

export const ActionModal: React.FC<ActionModalProps> = ({
  customer,
  onClose,
  onTogglePayment,
  onEdit,
  onDelete,
}) => {
  if (!customer) return null;

  const isPaid = isCustomerPaidThisMonth(customer);

  return (
    <div className="md3-overlay" onClick={onClose}>
      <div className="md3-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="md3-drag-handle" />

        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <h3 style={{ margin: 0, fontSize: '21px', fontWeight: 800, color: 'var(--md-sys-color-on-surface)' }}>
            {customer.name}
          </h3>
          <p style={{ margin: '6px 0 0', fontSize: '14px', fontWeight: 600, color: 'var(--md-sys-color-on-surface-variant)' }}>
            SMS অ্যাকাউন্ট: {customer.sms}
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button
            type="button"
            className={isPaid ? 'md3-btn-outlined' : 'md3-btn-filled'}
            style={{
              minHeight: '54px',
              fontSize: '16px',
              backgroundColor: isPaid ? 'var(--md-sys-color-warning-container)' : 'var(--md-sys-color-success)',
              color: isPaid ? 'var(--md-sys-color-warning)' : 'var(--md-sys-color-on-success)',
              borderColor: isPaid ? 'var(--md-sys-color-warning)' : 'transparent',
            }}
            onClick={() => {
              onTogglePayment(customer);
              onClose();
            }}
          >
            {isPaid ? '↩️ বকেয়া মার্ক করুন' : '✅ বিল পরিশোধিত মার্ক করুন'}
          </button>

          <button
            type="button"
            className="md3-btn-tonal"
            style={{ minHeight: '54px', fontSize: '16px' }}
            onClick={() => {
              onEdit(customer);
              onClose();
            }}
          >
            ✏️ তথ্য সম্পাদনা করুন
          </button>

          <button
            type="button"
            className="md3-btn-outlined md3-btn-danger"
            style={{ minHeight: '54px', fontSize: '16px' }}
            onClick={() => {
              const target = customer;
              onClose();
              onDelete(target);
            }}
          >
            🗑️ গ্রাহকের তথ্য মুছে ফেলুন
          </button>

          <button
            type="button"
            className="md3-btn-outlined"
            style={{
              borderColor: 'transparent',
              color: 'var(--md-sys-color-on-surface-variant)',
              marginTop: '2px',
            }}
            onClick={onClose}
          >
            বাতিল
          </button>
        </div>
      </div>
    </div>
  );
};
