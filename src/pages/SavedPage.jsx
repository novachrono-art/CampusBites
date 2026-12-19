import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { DishCard } from '../components/cards/DishCard.jsx';
import { DishDetailDialog } from '../components/cards/DishDetailDialog.jsx';
import { EmptyState, SampleDataNotice } from '../components/ui/StateDisplay.jsx';
import { useSaved } from '../features/catalog/SavedContext.jsx';
import { SAMPLE_DISHES } from '../features/catalog/sampleCatalog.js';

export function SavedPage() {
  const navigate = useNavigate();
  const { savedIds, isSaved, toggleSaved } = useSaved();
  const [selectedDish, setSelectedDish] = useState(null);

  const savedDishes = SAMPLE_DISHES.filter((dish) => savedIds.includes(dish.id));

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Saved dishes</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Keep your favourite meals and snacks handy across campus canteens.
        </p>
      </div>

      <SampleDataNotice message="Preview saves are stored in this browser until account sync is connected to the live database." />

      {savedDishes.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No saved dishes yet"
          description="Tap the heart icon on any dish card to bookmark meals you want to find quickly later."
          actionLabel="Explore dishes"
          onAction={() => navigate('/explore')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {savedDishes.map((dish) => (
            <DishCard
              key={dish.id}
              dish={dish}
              saved={isSaved(dish.id)}
              onToggleSave={toggleSaved}
              onSelect={setSelectedDish}
            />
          ))}
        </div>
      )}

      <DishDetailDialog
        dish={selectedDish}
        open={Boolean(selectedDish)}
        onClose={() => setSelectedDish(null)}
        saved={selectedDish ? isSaved(selectedDish.id) : false}
        onToggleSave={toggleSaved}
      />
    </div>
  );
}
