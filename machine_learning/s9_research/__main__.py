"""Command entry for optional offline experiments; importing the live application never runs this."""

from .workflow import main

raise SystemExit(main())
