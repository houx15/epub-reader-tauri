use crate::db::{
    settings::{load, save_field, Settings},
    Db,
};
use crate::error::AppError;

pub fn get_settings(db: &Db, book_id: Option<&str>) -> Result<Settings, AppError> {
    load(db, book_id)
}

pub fn set_setting(
    db: &Db,
    book_id: Option<&str>,
    key: &str,
    value: &str,
) -> Result<(), AppError> {
    save_field(db, book_id, key, value)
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
    fn get_returns_defaults() {
        let d = db();
        let s = get_settings(&d, None).unwrap();
        assert_eq!(s.theme, "light");
    }

    #[test]
    fn set_then_get_roundtrip() {
        let d = db();
        set_setting(&d, None, "theme", "dark").unwrap();
        set_setting(&d, None, "fontSize", "20").unwrap();
        let s = get_settings(&d, None).unwrap();
        assert_eq!(s.theme, "dark");
        assert_eq!(s.font_size, 20);
    }

    #[test]
    fn invalid_key_errors() {
        let d = db();
        assert!(set_setting(&d, None, "bogus", "x").is_err());
    }
}
