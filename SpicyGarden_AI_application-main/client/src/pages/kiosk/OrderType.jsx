import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useSession from '../../hooks/useSession';
import Header from '../../components/common/Header';

const ORDER_TYPES = [
  {
    id: 'dine_in',
    icon: 'restaurant',
    label: 'Dine In',
    description: 'Enjoy your meal in our restaurant',
    hasTableInput: true,
  },
  {
    id: 'takeaway',
    icon: 'takeout_dining',
    label: 'Takeaway',
    description: 'Grab your food and go',
    hasTableInput: false,
  },
];

export default function OrderType() {
  const navigate = useNavigate();
  const { setOrderType, setTableNumber } = useSession();
  const [selected, setSelected] = useState(null);
  const [tableInput, setTableInput] = useState('');

  const handleContinue = () => {
    if (!selected) return;
    setOrderType(selected);
    if (selected === 'dine_in' && tableInput) {
      setTableNumber(tableInput);
    }
    navigate('/menu');
  };

  return (
    <div className="min-h-screen bg-background">
      <Header showBack title="Select Your Order Type" />

      <main className="flex flex-col items-center px-4 sm:px-6 pt-6 pb-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-3xl">
          {ORDER_TYPES.map((type) => (
            <button
              key={type.id}
              onClick={() => setSelected(type.id)}
              className={`bg-white rounded-2xl p-5 sm:p-8 flex flex-col items-center gap-4 text-center touch-ripple transition-all duration-200 active:scale-[0.97] ${
                selected === type.id
                  ? 'border-3 border-primary bg-primary-fixed shadow-lg'
                  : 'border-2 border-transparent hover:border-outline-variant hover:shadow-md'
              }`}
              style={selected === type.id ? { borderWidth: '3px' } : {}}
            >
              <span
                className={`material-symbols-outlined text-[40px] ${
                  selected === type.id ? 'text-primary' : 'text-on-surface-variant'
                }`}
                style={{ fontVariationSettings: "'FILL' 1" }}
              >
                {type.icon}
              </span>
              <span className="text-base font-semibold text-on-surface">
                {type.label}
              </span>
              <span className="text-sm text-on-surface-variant">
                {type.description}
              </span>
              {type.hasTableInput && selected === 'dine_in' && (
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Table Number (optional)"
                  value={tableInput}
                  onChange={(e) => setTableInput(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-xs h-11 px-4 rounded-xl bg-surface-container border border-outline-variant text-sm text-on-surface placeholder:text-on-surface-variant/50 focus:outline-none focus:border-primary transition-colors"
                />
              )}
            </button>
          ))}
        </div>

        {selected && (
          <button
            onClick={handleContinue}
            className="mt-8 w-full max-w-3xl h-12 bg-primary text-on-primary rounded-xl text-base font-semibold shimmer-btn touch-ripple transition-all duration-200 active:scale-[0.97] hover:shadow-lg"
          >
            Continue
          </button>
        )}
      </main>
    </div>
  );
}
