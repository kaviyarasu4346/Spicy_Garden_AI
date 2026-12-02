export default function VegBadge({ foodType }) {
  const isVeg = foodType === 'veg';

  return (
    <span className="inline-flex items-center gap-1.5 bg-white/90 backdrop-blur-sm rounded-lg px-3 py-1 font-label-sm">
      {isVeg ? (
        <>
          <span className="w-3.5 h-3.5 rounded-full border-2 border-green-700 flex items-center justify-center">
            <span className="w-1.5 h-1.5 rounded-full bg-green-700" />
          </span>
          <span className="text-green-800 font-semibold">VEG</span>
        </>
      ) : (
        <>
          <span className="material-symbols-outlined text-[14px] text-red-700" style={{ fontVariationSettings: "'FILL' 1" }}>
            restaurant
          </span>
          <span className="text-red-800 font-semibold">NON-VEG</span>
        </>
      )}
    </span>
  );
}
