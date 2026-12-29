# AquaCentral

Sistema de gestión para negocios de agua purificada y hielo. Funciona en el navegador, en computadora y en teléfono.

**Pruébalo:** https://aquacentral.netlify.app (15 días gratis, sin instalar nada)

## Qué hace

- **Punto de venta** de contado y a crédito, con precios en dólares y cobro en bolívares a la tasa BCV del día.
- **Clientes y cuentas por cobrar**, con comprobante para imprimir o guardar en PDF.
- **Botellones en planta:** qué dejó cada cliente, qué está listo y qué falta por entregar.
- **Inventario** con bitácora de cada movimiento.
- **Gastos y reportes** por día y por mes, con respaldo en CSV.
- **Registro por voz:** "tres recargas de Carlos Pérez".
- **Varios dispositivos a la vez** sobre los mismos datos.

## Tecnología

HTML, CSS y JavaScript sin framework ni compilación. Los datos y las cuentas están en Supabase, con reglas que aíslan a cada negocio. Se publica en Netlify.

```
public/
  index.html    Pantallas y ventanas
  css/          Estilos
  js/           Lógica, un archivo por módulo
netlify.toml    Configuración de publicación
```

Los archivos de `js` y `css` están numerados porque comparten variables: se cargan en ese orden.

## Verlo en local

```bash
python -m http.server 8080 --directory public
```

Luego abre http://localhost:8080. El registro por voz necesita Chrome.

## Derechos

© 2026 Aldemar Mendoza. Todos los derechos reservados. El código está a la vista como referencia: no se permite usarlo, copiarlo, modificarlo ni venderlo sin autorización escrita. Ver [LICENSE.md](LICENSE.md).

**Contacto y licencias:** [WhatsApp +58 412-5193973](https://wa.me/584125193973)
