export default function CategoryScroller({ categories, activeCategory, onSelect }) {
  return (
    <div className="flex overflow-x-auto gap-4 scrollbar-hide py-2">
      {categories.map((cat) => {
        const catId = cat._id || cat.id || cat.slug;
        const isActive = activeCategory === catId;
        return (
          <button
            key={catId}
            onClick={() => onSelect(cat)}
            className={`flex-shrink-0 px-5 sm:px-8 py-3 sm:py-4 rounded-full font-label-lg transition-all whitespace-nowrap min-h-touch-target-min ${
              isActive
                ? 'bg-primary text-on-primary shadow-md'
                : 'bg-surface-container-highest text-on-surface hover:bg-surface-variant'
            }`}
          >
            {cat.icon && (
              <span className="material-symbols-outlined text-[18px] mr-2 align-middle">
                {cat.icon}
              </span>
            )}
            {cat.name || cat.label}
          </button>
        );
      })}
    </div>
  );
}
