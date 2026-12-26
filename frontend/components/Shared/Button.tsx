import React from 'react';
import { ButtonVariant, buttonClass } from '../../constants/formClasses';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    (
        { variant = 'primary', type = 'button', className = '', ...rest },
        ref
    ) => (
        <button
            ref={ref}
            type={type}
            className={`${buttonClass(variant)} ${className}`.trim()}
            {...rest}
        />
    )
);
Button.displayName = 'Button';

export default Button;
