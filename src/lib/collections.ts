// Curated evergreen TMDB collections that get indexable pages.
// IDs are stable TMDB collection ids; the page 404s (and the sitemap entry
// simply won't resolve) if one ever disappears.

export interface CuratedCollection {
  id: string
  name: string
}

export const COLLECTIONS: CuratedCollection[] = [
  { id: '1241', name: 'Harry Potter' },
  { id: '119', name: 'The Lord of the Rings' },
  { id: '121938', name: 'The Hobbit' },
  { id: '10', name: 'Star Wars' },
  { id: '2344', name: 'The Matrix' },
  { id: '9485', name: 'Fast & Furious' },
  { id: '87359', name: 'Mission: Impossible' },
  { id: '404609', name: 'John Wick' },
  { id: '295', name: 'Pirates of the Caribbean' },
  { id: '2150', name: 'Shrek' },
  { id: '10194', name: 'Toy Story' },
  { id: '131296', name: 'The Hunger Games' },
  { id: '33514', name: 'Twilight' },
  { id: '726871', name: 'Dune' },
]
