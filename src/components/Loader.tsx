import React from 'react';

const Loader: React.FC = () => (
  <div className="flex flex-col items-center justify-center h-[200px] gap-3.5" style={{ color: 'hsl(var(--text3))' }}>
    <div className="spinner" />
    <span>Chargement...</span>
  </div>
);

export default Loader;
