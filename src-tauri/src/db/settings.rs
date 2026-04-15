use crate::db::Db;
use crate::error::AppError;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub font_family: String,
    pub font_size: u16,
    pub notes_font_size: u16,
    pub line_height: f32,
    pub margin: u16,
    pub justify: bool,
    pub cjk_spacing: bool,
    pub theme: String,
}

impl Settings {
    pub fn default_global() -> Self {
        Self {
            font_family: "serif".into(),
            font_size: 18,
            notes_font_size: 14,
            line_height: 1.6,
            margin: 48,
            justify: true,
            cjk_spacing: true,
            theme: "light".into(),
        }
    }
}

const VALID_THEMES: &[&str] = &["light", "dark", "system"];
const VALID_FONTS: &[&str] = &["serif", "sans", "system"];

pub fn load(db: &Db, book_id: Option<&str>) -> Result<Settings, AppError> {
    let mut s = Settings::default_global();
    apply_rows(db, None, &mut s)?;
    if book_id.is_some() {
        apply_rows(db, book_id, &mut s)?;
    }
    Ok(s)
}

fn apply_rows(db: &Db, book_id: Option<&str>, s: &mut Settings) -> Result<(), AppError> {
    let conn = db.conn();
    let mut stmt = conn.prepare(
        "SELECT key, value FROM settings WHERE (book_id IS ?1 OR book_id = ?1)",
    )?;
    let rows = stmt.query_map([book_id], |r| {
        Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
    })?;
    for row in rows {
        let (k, v) = row?;
        assign(s, &k, &v).ok();
    }
    Ok(())
}

pub fn save_field(
    db: &Db,
    book_id: Option<&str>,
    key: &str,
    value: &str,
) -> Result<(), AppError> {
    let mut scratch = Settings::default_global();
    assign(&mut scratch, key, value)?;
    db.conn().execute(
        "INSERT INTO settings (book_id, key, value) VALUES (?1,?2,?3)
         ON CONFLICT(book_id, key) DO UPDATE SET value = excluded.value",
        rusqlite::params![book_id, key, value],
    )?;
    Ok(())
}

fn assign(s: &mut Settings, key: &str, value: &str) -> Result<(), AppError> {
    match key {
        "fontFamily" => {
            if !VALID_FONTS.contains(&value) {
                return Err(AppError::Invalid(format!("fontFamily: {value}")));
            }
            s.font_family = value.into();
        }
        "fontSize" => {
            let n: u16 = value
                .parse()
                .map_err(|_| AppError::Invalid("fontSize".into()))?;
            if !(12..=32).contains(&n) {
                return Err(AppError::Invalid("fontSize range".into()));
            }
            s.font_size = n;
        }
        "notesFontSize" => {
            let n: u16 = value
                .parse()
                .map_err(|_| AppError::Invalid("notesFontSize".into()))?;
            if !(10..=20).contains(&n) {
                return Err(AppError::Invalid("notesFontSize range".into()));
            }
            s.notes_font_size = n;
        }
        "lineHeight" => {
            let n: f32 = value
                .parse()
                .map_err(|_| AppError::Invalid("lineHeight".into()))?;
            if !(1.2..=2.2).contains(&n) {
                return Err(AppError::Invalid("lineHeight range".into()));
            }
            s.line_height = n;
        }
        "margin" => {
            let n: u16 = value
                .parse()
                .map_err(|_| AppError::Invalid("margin".into()))?;
            if !(16..=120).contains(&n) {
                return Err(AppError::Invalid("margin range".into()));
            }
            s.margin = n;
        }
        "justify" => s.justify = matches!(value, "true" | "1"),
        "cjkSpacing" => s.cjk_spacing = matches!(value, "true" | "1"),
        "theme" => {
            if !VALID_THEMES.contains(&value) {
                return Err(AppError::Invalid(format!("theme: {value}")));
            }
            s.theme = value.into();
        }
        other => return Err(AppError::Invalid(format!("unknown key: {other}"))),
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::Db;

    fn db() -> Db {
        let d = Db::open_in_memory().unwrap();
        d.run_migrations().unwrap();
        d
    }

    #[test]
    fn default_when_empty() {
        let d = db();
        let s = load(&d, None).unwrap();
        assert_eq!(s, Settings::default_global());
    }

    #[test]
    fn set_and_get_global() {
        let d = db();
        save_field(&d, None, "theme", "dark").unwrap();
        save_field(&d, None, "fontSize", "22").unwrap();
        let s = load(&d, None).unwrap();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.font_size, 22);
    }

    #[test]
    fn per_book_overrides_global() {
        let d = db();
        d.conn()
            .execute(
                "INSERT INTO books (id,title,author,format,file_path,file_hash,added_at) VALUES ('b1','T','A','epub','/x','h',0)",
                [],
            )
            .unwrap();
        save_field(&d, None, "theme", "dark").unwrap();
        save_field(&d, Some("b1"), "theme", "system").unwrap();
        let g = load(&d, None).unwrap();
        let b = load(&d, Some("b1")).unwrap();
        assert_eq!(g.theme, "dark");
        assert_eq!(b.theme, "system");
        assert_eq!(b.font_family, Settings::default_global().font_family);
    }

    #[test]
    fn invalid_field_rejected() {
        let d = db();
        let err = save_field(&d, None, "nope", "x").unwrap_err();
        assert!(matches!(err, crate::error::AppError::Invalid(_)));
    }

    #[test]
    fn invalid_value_rejected() {
        let d = db();
        assert!(save_field(&d, None, "fontSize", "99999").is_err());
        assert!(save_field(&d, None, "notesFontSize", "99999").is_err());
        assert!(save_field(&d, None, "theme", "neon").is_err());
    }
}
