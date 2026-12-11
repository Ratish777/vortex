# Vortex RAG Evaluation Results (offline mode)

| Configuration | Chunks | Hit-Rate@8 | MRR | Ingest s / 100 pages |
| --- | ---: | ---: | ---: | ---: |
| 400 tok | no overlap | vector | no rerank | 30 | 93.33% | 0.8500 | 0.014s |
| 400 tok | overlap | vector | no rerank | 30 | 93.33% | 0.8500 | 0.016s |
| 800 tok | no overlap | vector | no rerank | 30 | 93.33% | 0.8500 | 0.017s |
| 800 tok | overlap | vector | no rerank | 30 | 93.33% | 0.8500 | 0.014s |
| 800 tok | overlap | hybrid (RRF) | no rerank | 30 | 96.67% | 0.9250 | 0.014s |
| 800 tok | overlap | hybrid (RRF) | rerank | 30 | 100.00% | 0.9833 | 0.014s |
