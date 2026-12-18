-- Сначала приводим обе связи 1:N к одной строке на продажу.
WITH costs AS (
  SELECT a.sale, SUM(a.qty*r.price) AS cost
  FROM allocation a JOIN receipt r ON r.id=a.receipt GROUP BY a.sale
), fees AS (
  SELECT sale, SUM(amount) AS expenses,
         SUM(CASE WHEN kind='commission' THEN amount ELSE 0 END) AS commission,
         SUM(CASE WHEN kind='shipping' THEN amount ELSE 0 END) AS shipping,
         SUM(CASE WHEN kind='ads' THEN amount ELSE 0 END) AS ads
  FROM expense GROUP BY sale
)
SELECT s.id,s.day,l.product,l.market,l.sku,s.qty,s.price,s.qty*s.price AS revenue,
       c.cost,COALESCE(f.expenses,0) AS expenses,COALESCE(f.commission,0) AS commission,
       COALESCE(f.shipping,0) AS shipping,COALESCE(f.ads,0) AS ads,
       s.qty*s.price-c.cost-COALESCE(f.expenses,0) AS profit
FROM sale s JOIN listing l ON s.listing=l.id
JOIN costs c ON c.sale=s.id LEFT JOIN fees f ON f.sale=s.id
WHERE s.day BETWEEN :start AND :end ORDER BY s.day,s.id;
