import { Link } from '@/components/ui/link'
import { WaterPhoto } from '@/components/ui/water-photo'
import { activities, lifePhotos } from '@/lib/content/portfolio'
import s from './activities.module.css'

type Activity = (typeof activities)[number]

function PlaceAndTime({ activity }: { activity: Activity }) {
  const { place, time, url } = activity
  if (!(place || time)) return null
  return (
    <p className={s.place}>
      {url && place ? (
        <Link href={url} className={s.link}>
          {place}
        </Link>
      ) : (
        place
      )}
      {place && time && ', '}
      {time}
    </p>
  )
}

export function Activities() {
  return (
    <section id="other-experience" className={s.activities}>
      <h2 className="section-heading">Other experience</h2>
      <div className={s.grid}>
        {activities.map((activity) => (
          <article key={activity.title} className={s.activity}>
            <h3 className={s.title}>{activity.title}</h3>
            <PlaceAndTime activity={activity} />
            {activity.text && <p className={s.text}>{activity.text}</p>}
          </article>
        ))}
      </div>
      <div className={s.photos}>
        {lifePhotos.map((photo) => (
          <figure key={photo.src}>
            <WaterPhoto
              src={photo.src}
              alt={photo.alt}
              sizes="(max-width: 799px) 100vw, 45vw"
              className={s.photoFrame}
            />
            <figcaption>{photo.caption}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
