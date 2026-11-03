Dinou 9.0.3 vs Next.js 16.4.3: comparativa benchmark exhaustiva

Hola. He desarrollado Dinou en su versión 9.0.3 y lo he puesto en comparación contra la ultima versión de Next.js, la 16.4.3 y aquí están los resultados:

[tablas resultados report run2]

Como se puede ver por los resultados, Dinou saca ventaja o mejora los resultados de next.js en todos los apartados salvo en el de idle memory, donde next.js es mejor. Además conviene aclarar que Dinou se ha ejecutado en dos modos, modo por defecto o vendorized y modo sin vendorizar o unvendorized (la diferencia entre los dos es que el por defecto usa el código pre-compilado de la mayor parte de las dependencias de Dinou y el segundo no, ataca a node_modules). Las diferencias entre Dinou vendorizado y sin vendorizar entran dentro del ratio [ratio].

Los resultados del test de verificación demuestran además lo que podría significar un hecho trascendente para Dinou, y es que éste podría ser en la actualidad el único framework 3D puro (Temporal Segmentation x Horizontal Segmentation x Vertical Segmentation) del mundo, al pasar los 36 tests de 36 en verde todas las veces, mientras que Next.js ha fallado en 5 todas las veces y en 1 ha pasado el 80% de las veces en run1 (flaky). Por este último motivo Next.js, que sería el otro framework en el mundo con aspiraciones a 3D, se quedaría en 2.5D y no 3D.

Respecto a lo de Temporal Segmentation, comentar que sería el PPR. La segmentación horizontal sería la distinción y separación a la hora de renderizar de layouts y pages, y la segmentación vertical es el cacheado independiente dentro de una misma page de componentes individuales.

Comentar también que se hicieron dos corridas de los tests o prueba benchmark, siendo la varianza de resultados entre las mismas de [varianza].

Para más información acerca del repo del benchmark y de Dinou se pueden consultar los siguientes enlaces:
[enlace al repo del benchmark]
[enlace a la web de Dinou]

Gracias! Cualquier feedback o comentario al respecto será bienvenido.