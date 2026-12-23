import { Link } from '@/components/ui/link'
import { WaterPhoto } from '@/components/ui/water-photo'
import { activities, lifePhotos } from '@/lib/content/portfolio'
import s from './activities.module.css'

export function Activities() {
  return (
    <section id="other-experience" className={s.activities}>
      <h2 className="section-heading">Other experience</h2>
      <div className={s.grid}>
        {activities.map((activity) => (
          <article key={activity.title} className={s.activity}>
            <h3 className={s.title}>{activity.title}</h3>
            {(activity.place || activity.time) && (
              <p className={s.place}>
                {activity.url && activity.place ? (
                  <Link href={activity.url} className={s.link}>
                    {activity.place}
                  </Link>
                ) : (
                  activity.place
                )}
                {activity.place && activity.time && ', '}
                {activity.time}
              </p>
            )}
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
