import React from 'react';

export default function BrandMark({ small = false }) {
  return <span className={`brand-mark${small ? ' brand-mark--small' : ''}`} aria-label="Guess It">
    <span className="brand-mark__top">GUESS</span>
    <span className="brand-mark__bottom">IT<span className="brand-mark__bang">!</span></span>
    <svg className="brand-mark__scribble" viewBox="0 0 190 28" fill="none" aria-hidden="true">
      <path d="M4 18C38 4 69 26 99 14C126 3 155 9 184 5M28 24C73 10 113 23 159 15" stroke="currentColor" strokeWidth="6" strokeLinecap="round" />
    </svg>
  </span>;
}
