import React from 'react';

const FormInput = ({
  label,
  type = 'text',
  name,
  value,
  onChange,
  placeholder,
  error,
  success,
  loading,
  disabled,
  required = false,
  ...props
}) => {
  return (
    <div className="mb-4">
      <label htmlFor={name} className="block text-sm font-medium text-gray-700 mb-2">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>

      <div className="relative">
        <input
          id={name}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder || `Enter ${label}`}
          className={`w-full px-4 py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500 transition-colors ${
            error ? 'border-red-500 focus:ring-red-500' : ''
          }`}
          disabled={loading || disabled}
          required={required}
          {...props}
        />

        {loading && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center text-xs text-gray-500">
            Loading...
          </div>
        )}
      </div>

      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {success && !error && <p className="mt-1 text-xs text-green-600">✓ {success}</p>}
    </div>
  );
};

export default FormInput;
export { FormInput };
