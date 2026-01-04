import React from 'react';
import { VotingIcons } from '../assets/voting-icons';

const IconComponent = ({ icon, className = "", size = "24" }) => {
  const iconSvg = VotingIcons[icon];
  
  if (!iconSvg) {
    console.warn(`Icon "${icon}" not found in VotingIcons`);
    return null;
  }

  return (
    <span 
      className={`inline-block ${className}`}
      style={{ width: `${size}px`, height: `${size}px` }}
      dangerouslySetInnerHTML={{ __html: iconSvg }}
    />
  );
};

export default IconComponent;
