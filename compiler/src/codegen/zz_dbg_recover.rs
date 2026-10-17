//! TEMPORARY debug only: dump disclosure query facts for leading-any + first.
//! Delete before any release.
use crate::analysis::catalog::{CatalogRequest, load_catalog};
use crate::analysis::check_program;
use crate::source::{SourceDb, Span};
use std::path::Path;

const BASE: &str = include_str!("../../tests/fixtures/first-query-conjunction.can");

#[test]
fn zz_dump_leading_any_first_facts() {
    let source = BASE.replace(
        " scenario go_conj(p:P,n:int,r:text) -> int by=members\n  do\n",
        " scenario go_conj(p:P,n:int,r:text) -> int by=members\n  require any(p.C as x,x.v==n)\n  do\n",
    );
    let mut db = SourceDb::new();
    let file = db.add("zz-minimal.can".into(), source);
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap();
    let path = root.join("packages/cloudflare/dist/native-catalog.json");
    let (catalog, diagnostics) = load_catalog(&CatalogRequest {
        flag: Some(&path),
        env: None,
        cwd: root,
        primary: Span::new(file, 0, 0),
    });
    assert!(diagnostics.is_empty(), "{diagnostics:?}");
    let catalog = catalog.unwrap();
    let (program, diagnostics) = check_program(&db, &[file], Some(&catalog));
    assert!(diagnostics.is_empty(), "{diagnostics:?}");
    let (ir, diagnostics) = crate::codegen::ir::build(&program, &db, Some(&catalog));
    assert!(diagnostics.is_empty(), "{diagnostics:?}");
    for item in &ir.items {
        if item.canonical == "ConjSources.go_conj" {
            match ir.scenario_disclosures.get(&item.id) {
                Some(crate::analysis::scenario_disclosure::ScenarioDisclosure::Declined(decline)) => {
                    eprintln!("DECLINED reason={:?} node={:?}", decline.reason, decline.node);
                    if let Some(facts) = decline.source_facts.as_deref() {
                        for query in facts.queries.as_deref().unwrap_or_default() {
                            eprintln!(
                                "QUERY id={} alias={:?} predicate={:?} first={:?} count={:?} influences={:?}",
                                query.id, query.alias, query.predicate, query.first.is_some(),
                                query.count.is_some(),
                                query.influences.iter().map(|influence| (influence.id.clone(), influence.query_id.clone())).collect::<Vec<_>>(),
                            );
                        }
                    }
                }
                other => eprintln!("DISCLOSURE: {other:?}"),
            }
        }
    }
    panic!("intentional dump");
}
