'use client';

import { Star } from 'lucide-react';
import { useState } from 'react';

const labels = ['Poor', 'Fair', 'Average', 'Good', 'Excellent'];

export function StarPicker({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const [preview, setPreview] = useState(0);
  const active = preview || value;
  return (
    <div className="review-star-picker" role="radiogroup" aria-label="Rating">
      <div className="review-star-picker-buttons" onMouseLeave={() => setPreview(0)}>
        {labels.map((label, index) => {
          const rating = index + 1;
          return (
            <button key={rating} type="button" role="radio" aria-checked={value === rating} aria-label={`${rating} out of 5, ${label}`} onMouseEnter={() => setPreview(rating)} onClick={() => onChange(rating)} onKeyDown={(event) => { if (event.key === 'ArrowRight' || event.key === 'ArrowUp') { event.preventDefault(); onChange(Math.min(5, rating + 1)); } if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') { event.preventDefault(); onChange(Math.max(1, rating - 1)); } }}>
              <Star aria-hidden="true" className={rating <= active ? 'is-selected' : ''} />
            </button>
          );
        })}
      </div>
      <span className="review-star-picker-label">{active ? `${active} ${labels[active - 1]}` : 'Select a rating'}</span>
    </div>
  );
}
