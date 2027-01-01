- Create a new db
```bash
  createdb -h localhost -p 5432 -U "$DB_USERNAME" superchat
```

- Open psql SLI
```bash
  psql -h localhost -p 5432 -U "$DB_USERNAME" -d superchat
```