import { Link } from '@/components/ui/link'
import { activities } from '@/lib/content/portfolio'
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
    </section>
  )
}
