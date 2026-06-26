import React from 'react';
import { getInitials } from '../../lib/utils';

interface AvatarProps {
  name: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  imageUrl?: string;
}

export const Avatar: React.FC<AvatarProps> = ({ name, color, size = 'md', imageUrl }) => {
  const sizeClass = `avatar-${size}`;

  if (imageUrl) {
    return (
      <img 
        src={imageUrl} 
        alt={name} 
        className={`avatar-circle ${sizeClass}`}
        style={{ objectFit: 'cover', border: '2px solid var(--border)' }}
      />
    );
  }

  // If we have a custom HEX color, apply it as background, with white text for high contrast.
  // Otherwise, fallback to the theme default primary style.
  const style = color 
    ? { backgroundColor: color, color: '#FFFFFF' }
    : undefined;

  return (
    <span className={`avatar-circle ${sizeClass}`} style={style}>
      {getInitials(name)}
    </span>
  );
};
export default Avatar;
