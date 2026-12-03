use std::fs;
use std::path::Path;

use image::{DynamicImage, ImageBuffer, Rgb, Rgba, RgbaImage};
use tempfile::tempdir;

use photopeak_lib::imaging::params::{
    EditParams, ExportFormat, ExportOptions, RetouchKind, RetouchOp,
};
use photopeak_lib::imaging::pipeline::{
    apply_retouch_ops, batch_export_edited_sync, read_sidecar, write_sidecar,
};
use photopeak_lib::library::db::{LibraryDb, PhotoQuery};
use photopeak_lib::library::file_ops::{
    export_photo_copy_sync, validate_safe_path, validate_writable_image_path,
};
use photopeak_lib::library::indexer::scan_folder_sync;

fn save_sample_png(path: &Path) {
    let img: ImageBuffer<Rgb<u8>, Vec<u8>> =
        ImageBuffer::from_fn(32, 32, |x, y| Rgb([(x * 6) as u8, (y * 6) as u8, 120]));
    DynamicImage::ImageRgb8(img).save(path).expect("save png");
}

#[test]
fn path_validation_blocks_parent_traversal_and_unsafe_extensions() {
    assert!(validate_safe_path(Path::new("../secret.txt")).is_err());
    assert!(validate_safe_path(Path::new("dir\\..\\escape.jpg")).is_err());
    assert!(validate_writable_image_path(Path::new("C:\\out\\payload.exe")).is_err());
    assert!(validate_writable_image_path(Path::new("C:\\out\\photo.webp")).is_ok());

    let dir = tempdir().expect("tempdir");
    let db = LibraryDb::open(&dir.path().join("lib.db")).expect("db");
    assert!(export_photo_copy_sync(&db, 1, Path::new("../bad.jpg")).is_err());
}

#[test]
fn batch_export_preserves_distinct_files_with_identical_stems() {
    let dir = tempdir().expect("tempdir");
    let db = LibraryDb::open(&dir.path().join("lib.db")).expect("db");
    let cache_dir = dir.path().join("cache");
    let f1_dir = dir.path().join("f1");
    let f2_dir = dir.path().join("f2");
    let out_dir = dir.path().join("out");
    fs::create_dir_all(&f1_dir).expect("f1");
    fs::create_dir_all(&f2_dir).expect("f2");

    save_sample_png(&f1_dir.join("same.png"));
    save_sample_png(&f2_dir.join("same.png"));

    let f1 = db.add_folder(&f1_dir).expect("add f1");
    let f2 = db.add_folder(&f2_dir).expect("add f2");
    scan_folder_sync(&db, &f1, &cache_dir, |_| {}).expect("scan f1");
    scan_folder_sync(&db, &f2, &cache_dir, |_| {}).expect("scan f2");

    let ids: Vec<i64> = db
        .query_photos(&PhotoQuery::default())
        .expect("query")
        .items
        .into_iter()
        .map(|p| p.id)
        .collect();
    assert_eq!(ids.len(), 2);

    let exported = batch_export_edited_sync(
        &db,
        &ids,
        &EditParams::default(),
        &out_dir,
        &ExportOptions {
            format: ExportFormat::Jpeg,
            quality: 85,
            preserve_exif: false,
        },
        |_, _| {},
    )
    .expect("batch export");
    assert_eq!(exported, 2);

    let count = fs::read_dir(&out_dir).expect("read out").count();
    assert_eq!(count, 2, "Duplicate stems must produce 2 separate files");
}

#[test]
fn like_wildcards_escaped_and_rescan_skips_unchanged_thumbs() {
    let dir = tempdir().expect("tempdir");
    let db = LibraryDb::open(&dir.path().join("lib.db")).expect("db");
    let cache_dir = dir.path().join("cache");
    let src_dir = dir.path().join("pics");
    fs::create_dir_all(&src_dir).expect("mkdir");

    save_sample_png(&src_dir.join("100%_real.png"));
    save_sample_png(&src_dir.join("normal_shot.png"));

    let folder = db.add_folder(&src_dir).expect("add folder");
    let first = scan_folder_sync(&db, &folder, &cache_dir, |_| {}).expect("first scan");
    assert_eq!(first.indexed, 2);
    assert_eq!(first.thumbnails_generated, 2);

    // Second scan on unchanged files skips redundant thumbnail generation
    let second = scan_folder_sync(&db, &folder, &cache_dir, |_| {}).expect("second scan");
    assert_eq!(second.indexed, 2);
    assert_eq!(second.thumbnails_generated, 0);

    // Search for literal '%' matches only '100%_real.png', not 'normal_shot.png'
    let found = db
        .query_photos(&PhotoQuery {
            search: Some("%".to_string()),
            ..Default::default()
        })
        .expect("query %");
    assert_eq!(found.total, 1);
    assert_eq!(found.items[0].file_name, "100%_real.png");
}

#[test]
fn retouch_roi_and_sidecar_roundtrip_work() {
    let mut img = RgbaImage::from_pixel(40, 40, Rgba([10, 20, 30, 255]));
    for y in 4..12 {
        for x in 4..12 {
            img.put_pixel(x, y, Rgba([220, 210, 200, 255]));
        }
    }
    apply_retouch_ops(
        &mut img,
        &[RetouchOp {
            id: "c1".to_string(),
            kind: RetouchKind::Clone,
            x: 0.5,
            y: 0.5,
            radius: 0.1,
            source_x: Some(0.2),
            source_y: Some(0.2),
        }],
    );
    assert!(img.get_pixel(20, 20)[0] > 150);

    let dir = tempdir().expect("tempdir");
    let photo = dir.path().join("shot.jpg");
    let params = EditParams::default();
    write_sidecar(&photo, &params).expect("write sidecar");
    assert_eq!(read_sidecar(&photo).expect("read").as_ref(), Some(&params));
}
