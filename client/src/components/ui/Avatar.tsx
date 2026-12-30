import { colorForName, initials } from '../../lib/format';

interface AvatarProps {
  name: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  title?: string;
}

export function Avatar({ name, color, size = 'md', className = '', title }: AvatarProps) {
  const palette = color || colorForName(name);
  return (
    <span
      className={`avatar avatar--${size} ${className}`}
      data-color={palette}
      title={title ?? name}
      aria-label={name}
    >
      {initials(name)}
    </span>
  );
}
