import RelatedCarousel from './RelatedCarousel'
import { genreByTmdbId, genrePath } from '@/lib/genres'
import { getActorRail, getGenreRail } from '@/lib/relatedContent'

interface RelatedRailsProps {
  mediaType: 'movie' | 'tv'
  id: number
  cast: { id: number; name: string }[]
  genres: { id: number; name: string }[]
}

export default async function RelatedRails({
  mediaType,
  id,
  cast,
  genres,
}: RelatedRailsProps) {
  const leadActor = cast[0]
  const primaryGenre = genres[0]
  if (!leadActor && !primaryGenre) return null

  const [actorMovies, genreMovies] = await Promise.all([
    leadActor
      ? getActorRail(leadActor.id, { mediaType, id })
      : Promise.resolve([]),
    primaryGenre
      ? getGenreRail(mediaType, primaryGenre.id, id)
      : Promise.resolve([]),
  ])

  const linkedGenre = primaryGenre ? genreByTmdbId(primaryGenre.id) : null
  const isTv = mediaType === 'tv'

  return (
    <>
      {leadActor && actorMovies.length > 0 && (
        <RelatedCarousel
          title={`More with ${leadActor.name}`}
          hindiTitle={`और देखें · ${leadActor.name}`}
          subtitle={`Movies and series featuring ${leadActor.name}`}
          movies={actorMovies}
          moreHref={`/person/${leadActor.id}`}
          moreLabel="Full filmography"
        />
      )}
      {primaryGenre && genreMovies.length > 0 && (
        <RelatedCarousel
          title={`More ${primaryGenre.name} ${isTv ? 'Shows' : 'Movies'}`}
          hindiTitle={`और ${primaryGenre.name} ${isTv ? 'शोज़' : 'फिल्में'}`}
          subtitle={`Popular ${primaryGenre.name.toLowerCase()} picks you can watch next`}
          movies={genreMovies}
          moreHref={linkedGenre ? genrePath(linkedGenre) : undefined}
          moreLabel={linkedGenre ? `All ${linkedGenre.name}` : undefined}
        />
      )}
    </>
  )
}
