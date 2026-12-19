import { AppError } from '../utils/AppError.js';
import {
  buildPaginationMeta,
  evaluateCanteenStatus,
  formatOpeningHoursLabel,
} from '../utils/canteenHours.js';
import { buildOptimisedImageUrl } from '../utils/imageValidation.js';
import { paiseToInr } from '../utils/ratingMath.js';

function assertManagerOwnsCanteen(user, canteenId) {
  if (!user) {
    throw AppError.unauthorized('Authentication required.');
  }
  if (user.role === 'admin') return;
  if (user.role !== 'canteen_manager') {
    throw AppError.forbidden('You do not have permission to view canteen analytics.');
  }
  const assigned = Array.isArray(user.assignedCanteenIds)
    ? user.assignedCanteenIds.map((id) => String(id))
    : [];
  if (!assigned.includes(String(canteenId))) {
    throw AppError.forbidden('You are not assigned to view analytics for this canteen.');
  }
}

function serializeRankedDish(dish, minReviews) {
  const ratingCount = Number(dish.ratingCount || 0);
  const imageUrl = dish.imageUrl || null;
  return {
    id: String(dish._id ?? dish.id),
    name: dish.name,
    slug: dish.slug,
    pricePaise: Number(dish.pricePaise || 0),
    priceInr: paiseToInr(dish.pricePaise),
    availability: dish.availability || 'available',
    dietaryType: dish.dietaryType,
    ratingCount,
    averageRating: ratingCount > 0 ? Number(dish.averageRating || 0) : null,
    weightedRating: ratingCount > 0 ? Number(dish.weightedRating || 0) : null,
    hasSufficientRatings:
      typeof dish.hasSufficientRatings === 'boolean'
        ? dish.hasSufficientRatings
        : ratingCount >= minReviews,
    ratingStatus:
      ratingCount === 0
        ? 'unrated'
        : ratingCount < minReviews
          ? 'insufficient'
          : 'sufficient',
    thumbnailUrl: imageUrl ? buildOptimisedImageUrl(imageUrl, { width: 200, height: 150 }) : null,
  };
}

export function createManagerDashboardService({
  canteenRepo,
  analyticsRepo,
  clock = () => new Date(),
}) {
  async function getAnalytics(canteenId, { limit = 5, minReviews = 3 } = {}, user) {
    assertManagerOwnsCanteen(user, canteenId);

    const canteen = await canteenRepo.findById(canteenId);
    if (!canteen) {
      throw AppError.notFound('Canteen was not found.');
    }

    const [dishSummary, reviewSummary, rankings] = await Promise.all([
      analyticsRepo.getDishSummary(canteen._id ?? canteen.id),
      analyticsRepo.getReviewSummary(canteen._id ?? canteen.id),
      analyticsRepo.getDishRankings(canteen._id ?? canteen.id, { limit, minReviews }),
    ]);

    const status = evaluateCanteenStatus(canteen, clock());

    return {
      canteen: {
        id: String(canteen._id ?? canteen.id),
        name: canteen.name,
        slug: canteen.slug,
        description: canteen.description || '',
        campusLocation: canteen.campusLocation || '',
        campusZone: canteen.campusZone || '',
        manualStatus: canteen.manualStatus || 'auto',
        statusNote: canteen.statusNote || '',
        coverImage: canteen.coverImage?.url ? { url: canteen.coverImage.url } : null,
        openingHours: Array.isArray(canteen.openingHours) ? canteen.openingHours : [],
        hoursLabel: formatOpeningHoursLabel(canteen.openingHours),
        isOpen: status.isOpen,
        statusLabel: status.statusLabel,
        isActive: Boolean(canteen.isActive),
      },
      summary: {
        ...dishSummary,
        ...reviewSummary,
        insufficientRatingDishes: rankings.insufficientRatingDishes,
        minReviewsThreshold: minReviews,
      },
      rankings: {
        topRated: rankings.topRated.map((dish) => serializeRankedDish(dish, minReviews)),
        lowestRated: rankings.lowestRated.map((dish) => serializeRankedDish(dish, minReviews)),
        mostReviewed: rankings.mostReviewed.map((dish) => serializeRankedDish(dish, minReviews)),
      },
    };
  }

  async function listReviews(canteenId, { dishId, page = 1, limit = 10 } = {}, user) {
    assertManagerOwnsCanteen(user, canteenId);

    const canteen = await canteenRepo.findById(canteenId);
    if (!canteen) {
      throw AppError.notFound('Canteen was not found.');
    }

    const { items, total, dishMap, userMap } = await analyticsRepo.listRecentReviewsPaginated(
      canteen._id ?? canteen.id,
      { dishId, page, limit }
    );

    return {
      items: items.map((review) => {
        const dish = dishMap.get(String(review.dishId));
        const author = userMap.get(String(review.userId));
        return {
          id: String(review._id ?? review.id),
          dishId: String(review.dishId),
          dishName: dish?.name || 'Dish',
          dishSlug: dish?.slug || '',
          dishActive: dish ? Boolean(dish.isActive) : true,
          authorName: author?.name || 'CampusBites Student',
          rating: Number(review.rating),
          comment: review.comment || '',
          isEdited: Boolean(review.isEdited),
          createdAt: review.createdAt || null,
          updatedAt: review.updatedAt || null,
        };
      }),
      meta: buildPaginationMeta({ page, limit, total }),
    };
  }

  return {
    getAnalytics,
    listReviews,
  };
}
