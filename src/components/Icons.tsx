import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function IconBase({ children, ...props }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const SparkIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M12 2.8c.8 4.2 3 6.4 7.2 7.2-4.2.8-6.4 3-7.2 7.2-.8-4.2-3-6.4-7.2-7.2C9 9.2 11.2 7 12 2.8Z" /><path d="M19 16.5c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3Z" /></IconBase>
);
export const ListIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></IconBase>
);
export const PlusIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M12 5v14M5 12h14" /></IconBase>
);
export const CheckIcon = (props: IconProps) => (
  <IconBase {...props}><path d="m5 12 4 4L19 6" /></IconBase>
);
export const PencilIcon = (props: IconProps) => (
  <IconBase {...props}><path d="m4 20 4.2-1 10.4-10.4a2 2 0 0 0-2.8-2.8L5.4 16.2 4 20Z" /><path d="m14.5 7 2.8 2.8" /></IconBase>
);
export const TrashIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" /></IconBase>
);
export const ReturnIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M9 7 4 12l5 5" /><path d="M5 12h9a6 6 0 0 1 6 6v1" /></IconBase>
);
export const EyeOffIcon = (props: IconProps) => (
  <IconBase {...props}><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 4.2A10.6 10.6 0 0 1 12 4c5.3 0 9 4.7 9 8a7.8 7.8 0 0 1-1.4 3.7M6.6 6.6C4.3 8 3 10.3 3 12c0 3.3 3.7 8 9 8 1.4 0 2.7-.3 3.8-.8" /></IconBase>
);
export const ClockIcon = (props: IconProps) => (
  <IconBase {...props}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></IconBase>
);
export const CloudIcon = (props: IconProps) => (
  <IconBase {...props}><path d="M6.5 19h11a4.5 4.5 0 0 0 .6-9A6.5 6.5 0 0 0 5.7 8.4 5.4 5.4 0 0 0 6.5 19Z" /></IconBase>
);
