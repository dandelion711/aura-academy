# Certificate course languages

Certificate documents and PDF downloads now display the course language beside the course name, for example `Hanyu Jiaocheng · Chinese`. Certificate cards use the same language-name formatter. The label comes from the issued certificate's `language_code`, recognizing current and historical ISO codes; it does not depend on the document language or a later cohort edit.

Timofey Vorsin's two projected course records had retained the `classes.language` default of `English`. Their language metadata was corrected to `Chinese` on the hosted Aura University database. The affected class IDs are `d99f4323-0cb5-3108-bdbf-cad5f087a93a` and `f5dad84b-99db-d959-16b0-522f666f2cd5`. The existing course projection preserves language metadata when it updates a course. A read of `certificate_directory` under Timofey's authenticated role confirmed both progress records return Chinese. His issued certificate already had the correct `ZHO` language code.

The repair used the transaction-local course projection flag to update only language metadata, with the expected previous value and enrollment checked. No schema migration was required.

Validation: all 11 certificate unit tests passed; TypeScript, formatting, the production build, and deployment dry run passed. The student, teacher, admin, and public browser workflows passed in English and Russian, including English/Chinese document labels and identical desktop/mobile PDF downloads.

The Cloudflare frontend was published from an isolated source snapshot that excluded concurrent login and greeting edits. Deployment version: `6bfd1287-bb35-4179-ab49-367d0b31b98b`. The live Timofey certificate and PDF were checked after deployment.
